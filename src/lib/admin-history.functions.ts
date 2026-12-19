import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ADMIN_ACTION_GROUPS, type AdminActionGroup, auditDetailLines } from "@/lib/admin";
import { dateRangeBounds } from "@/lib/admin-overview";
import {
  type AdminDb,
  recordAdminAction,
  requireAdminAccess,
  restaurantName,
  userEmail,
} from "@/lib/admin-audit.server";

const PAGE_SIZE = 50;
const groupKeys = Object.keys(ADMIN_ACTION_GROUPS) as [AdminActionGroup, ...AdminActionGroup[]];

/** Display names and emails for a set of user ids. */
async function peopleByIds(db: AdminDb, ids: string[]) {
  const unique = [...new Set(ids)];
  const people = new Map<string, { name: string; email: string }>();
  if (!unique.length) return people;
  const [{ data: profiles }, emails] = await Promise.all([
    db.from("profiles").select("id, display_name").in("id", unique),
    Promise.all(unique.map(async (id) => [id, await userEmail(db, id)] as const)),
  ]);
  const names = new Map((profiles ?? []).map((row) => [row.id, row.display_name]));
  for (const [id, email] of emails) people.set(id, { name: names.get(id) ?? "", email });
  return people;
}

/** One page of admin history, newest first, with optional filters. Any admin may read it. */
export const listAdminHistory = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      restaurantId: z.string().uuid().optional(),
      actorId: z.string().uuid().optional(),
      targetUserId: z.string().uuid().optional(),
      group: z.enum(groupKeys).optional(),
      from: z.string().date().optional(),
      to: z.string().date().optional(),
      search: z.string().trim().max(80).optional(),
      before: z.string().datetime({ offset: true }).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const { db } = await requireAdminAccess(context.userId);
    let query = db
      .from("admin_audit_log")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(PAGE_SIZE + 1);
    if (data.restaurantId) query = query.eq("restaurant_id", data.restaurantId);
    if (data.actorId) query = query.eq("actor_id", data.actorId);
    if (data.targetUserId) {
      query = query.eq("target_type", "user").eq("target_id", data.targetUserId);
    }
    if (data.group) query = query.like("action", `${data.group}.%`);
    const bounds = dateRangeBounds(data.from, data.to);
    if (bounds.from) query = query.gte("created_at", bounds.from);
    if (bounds.to) query = query.lt("created_at", bounds.to);
    if (data.search) {
      query = query.ilike("target_label", `%${data.search.replace(/[%_\\]/g, "\\$&")}%`);
    }
    if (data.before) query = query.lt("created_at", data.before);

    const [{ data: rows, error }, { data: admins }] = await Promise.all([
      query,
      db.from("platform_admins").select("user_id"),
    ]);
    if (error) throw new Error("Could not load admin history");

    const page = rows.slice(0, PAGE_SIZE);
    const restaurantIds = [...new Set(page.flatMap((row) => row.restaurant_id ?? []))];
    const adminIds = (admins ?? []).map((row) => row.user_id);
    const [people, { data: restaurants }] = await Promise.all([
      peopleByIds(db, [...page.map((row) => row.actor_id), ...adminIds]),
      restaurantIds.length
        ? db.from("restaurants").select("id, name").in("id", restaurantIds)
        : Promise.resolve({ data: [] as { id: string; name: string }[] }),
    ]);
    const restaurantNames = new Map((restaurants ?? []).map((row) => [row.id, row.name]));

    return {
      entries: page.map((row) => {
        const actor = people.get(row.actor_id);
        return {
          id: row.id,
          createdAt: row.created_at,
          action: row.action,
          actorId: row.actor_id,
          actorName: actor?.name || actor?.email || "Admin",
          actorEmail: actor?.email ?? "",
          targetType: row.target_type,
          targetId: row.target_id,
          label: row.target_label,
          restaurantId: row.restaurant_id,
          // null when the restaurant has since been deleted
          restaurantName: row.restaurant_id
            ? (restaurantNames.get(row.restaurant_id) ?? null)
            : null,
          lines: auditDetailLines((row.details ?? {}) as Record<string, unknown>),
        };
      }),
      nextBefore: rows.length > PAGE_SIZE ? (page[page.length - 1]?.created_at ?? null) : null,
      admins: adminIds.map((id) => {
        const person = people.get(id);
        return { id, name: person?.name || person?.email || "Admin" };
      }),
    };
  });

const noteTarget = z.object({
  targetType: z.enum(["restaurant", "user"]),
  targetId: z.string().uuid(),
});

/** Private admin notes on one restaurant or user, newest first. */
export const listAdminNotes = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(noteTarget)
  .handler(async ({ data, context }) => {
    const { db, level, userId } = await requireAdminAccess(context.userId);
    const { data: notes, error } = await db
      .from("admin_notes")
      .select("*")
      .eq("target_type", data.targetType)
      .eq("target_id", data.targetId)
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) throw new Error("Could not load notes");
    const people = await peopleByIds(
      db,
      notes.map((note) => note.author_id),
    );
    return notes.map((note) => {
      const author = people.get(note.author_id);
      return {
        id: note.id,
        body: note.body,
        createdAt: note.created_at,
        authorName: author?.name || author?.email || "Admin",
        canDelete: level === "full" || note.author_id === userId,
      };
    });
  });

async function noteLabel(db: AdminDb, targetType: "restaurant" | "user", targetId: string) {
  return targetType === "restaurant" ? restaurantName(db, targetId) : userEmail(db, targetId);
}

export const addAdminNote = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(noteTarget.extend({ body: z.string().trim().min(1).max(4000) }))
  .handler(async ({ data, context }) => {
    const { db } = await requireAdminAccess(context.userId);
    const { data: note, error } = await db
      .from("admin_notes")
      .insert({
        target_type: data.targetType,
        target_id: data.targetId,
        author_id: context.userId,
        body: data.body,
      })
      .select("id")
      .single();
    if (error) throw new Error("The note could not be saved");
    await recordAdminAction(db, context.userId, {
      action: "note.add",
      targetType: data.targetType,
      targetId: data.targetId,
      label: await noteLabel(db, data.targetType, data.targetId),
      restaurantId: data.targetType === "restaurant" ? data.targetId : null,
    });
    return { id: note.id };
  });

/** Authors delete their own notes; a full admin may delete any note. */
export const deleteAdminNote = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ noteId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { db, level } = await requireAdminAccess(context.userId);
    const { data: note } = await db
      .from("admin_notes")
      .select("*")
      .eq("id", data.noteId)
      .maybeSingle();
    if (!note) return { deleted: true };
    if (level !== "full" && note.author_id !== context.userId) {
      throw new Error("Only the author or a full admin can delete this note.");
    }
    const { error } = await db.from("admin_notes").delete().eq("id", note.id);
    if (error) throw new Error("The note could not be deleted");
    const targetType = note.target_type === "user" ? "user" : "restaurant";
    await recordAdminAction(db, context.userId, {
      action: "note.delete",
      targetType,
      targetId: note.target_id,
      label: await noteLabel(db, targetType, note.target_id),
      restaurantId: targetType === "restaurant" ? note.target_id : null,
    });
    return { deleted: true };
  });
