import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LoaderCircle, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { addAdminNote, deleteAdminNote, listAdminNotes } from "@/lib/admin-history.functions";
import { formatDateTime } from "@/lib/format";

/** Private notes on one restaurant or user. Only admins ever see them. */
export function AdminNotes({
  targetType,
  targetId,
}: {
  targetType: "restaurant" | "user";
  targetId: string;
}) {
  const queryClient = useQueryClient();
  const queryKey = ["admin-notes", targetType, targetId];
  const [body, setBody] = useState("");
  const notes = useQuery({
    queryKey,
    queryFn: () => listAdminNotes({ data: { targetType, targetId } }),
  });
  const reload = async () => {
    await queryClient.invalidateQueries({ queryKey });
    await queryClient.invalidateQueries({ queryKey: ["admin-history"] });
  };
  const add = useMutation({
    mutationFn: () => addAdminNote({ data: { targetType, targetId, body } }),
    onSuccess: async () => {
      setBody("");
      await reload();
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Could not save the note"),
  });
  const remove = useMutation({
    mutationFn: (noteId: string) => deleteAdminNote({ data: { noteId } }),
    onSuccess: reload,
    onError: (err) => toast.error(err instanceof Error ? err.message : "Could not delete the note"),
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (body.trim()) add.mutate();
  };

  return (
    <div className="space-y-4">
      <form onSubmit={submit} className="space-y-2">
        <Label htmlFor={`note-${targetId}`}>Add a private note</Label>
        <Textarea
          id={`note-${targetId}`}
          value={body}
          maxLength={4000}
          rows={3}
          onChange={(event) => setBody(event.target.value)}
          placeholder="Only 3onShift admins can see notes."
        />
        <Button type="submit" size="sm" disabled={!body.trim() || add.isPending}>
          {add.isPending && <LoaderCircle className="animate-spin" />}
          Save note
        </Button>
      </form>

      {notes.isLoading ? (
        <LoaderCircle className="size-5 animate-spin text-primary" />
      ) : notes.error ? (
        <p className="text-sm text-destructive">Notes could not be loaded.</p>
      ) : !notes.data?.length ? (
        <p className="text-sm text-muted-foreground">No notes yet.</p>
      ) : (
        <ul className="space-y-3">
          {notes.data.map((note) => (
            <li key={note.id} className="rounded-xl border bg-background p-4">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                <p className="min-w-0 whitespace-pre-wrap break-words text-sm">{note.body}</p>
                {note.canDelete && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-7 shrink-0 text-muted-foreground hover:text-destructive"
                    aria-label="Delete note"
                    disabled={remove.isPending}
                    onClick={() => remove.mutate(note.id)}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                )}
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                {note.authorName} · {formatDateTime(note.createdAt)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
