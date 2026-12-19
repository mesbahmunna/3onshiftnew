import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { adminUpdateRestaurant } from "@/lib/admin.functions";
import { AGENT_PROMPT_MAX_LENGTH } from "@/lib/agent-prompt";

type Answer = { question: string; answer: string };

export function AdminAiTraining({ restaurantId, instructions, answers, onSaved }: {
  restaurantId: string; instructions: string | null;
  answers: Answer[]; onSaved: () => Promise<void>;
}) {
  const [prompt, setPrompt] = useState(instructions ?? "");
  const [questions, setQuestions] = useState(answers);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const save = useServerFn(adminUpdateRestaurant);
  const mutation = useMutation({
    mutationFn: () => save({ data: { restaurantId, agent_prompt: prompt, common_questions: questions } }),
    onSuccess: async () => { await onSaved(); toast.success("AI training and instructions saved"); },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Could not save AI training"),
  });
  const dirty = prompt !== (instructions ?? "") || JSON.stringify(questions) !== JSON.stringify(answers);
  return <div className="space-y-6 rounded-2xl border bg-card p-5 sm:p-6">
    <div><h2 className="text-xl font-semibold">AI training & instructions</h2>
      <p className="mt-2 text-sm text-muted-foreground">Teach this restaurant’s assistant how to speak and answer common questions. These are saved instructions and approved answers, not model retraining. Calls and chats already in progress may keep their earlier instructions.</p>
      <p className="mt-2 text-sm text-muted-foreground">This edits the same guidance the restaurant owner sees in Settings → Receptionist. It does not change other restaurants, the AI model or the voice.</p>
      <p className="mt-2 text-sm text-muted-foreground">For generic instructions that apply to every restaurant, use <Link to="/platform/settings" className="font-medium text-primary underline">Shared AI instructions in Platform settings</Link>.</p>
    </div>
    <section className="space-y-3"><Label htmlFor="admin-ai-instructions">Custom instructions</Label>
      <Textarea id="admin-ai-instructions" rows={10} maxLength={AGENT_PROMPT_MAX_LENGTH} value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="Describe the tone, recommendations and local knowledge the assistant should use." />
      <p className="text-xs text-muted-foreground">{prompt.length}/{AGENT_PROMPT_MAX_LENGTH} characters. Menu prices, availability, allergy safety, payment and full confirmation rules always take priority.</p>
      <details className="rounded-xl border p-4 text-sm"><summary className="cursor-pointer font-medium">How to write good training instructions</summary>
        <ul className="mt-3 list-disc space-y-2 pl-5"><li>Describe the tone: friendly, clear Australian English; one question at a time.</li><li>Give confirmed restaurant knowledge and explain how to recommend dishes from the saved menu.</li><li>For a repeated mistake, describe the desired behaviour: ask which size the customer wants before preparing the order.</li><li>Do not copy prices or opening hours here; update Menu or Details & Hours instead.</li><li>Do not paste customer personal details, passwords or API keys.</li></ul>
      </details>
    </section>
    <section className="space-y-4 border-t pt-5"><h3 className="font-semibold">Approved questions & answers</h3>
      <p className="text-sm text-muted-foreground">Add verified answers for common guest questions. These share the restaurant’s existing common-question list. Saving instructions does not automatically learn from past calls.</p>
      {questions.map((entry, index) => <div key={index} className="space-y-3 rounded-xl border p-4">
        <Label htmlFor={`training-question-${index}`}>Question {index + 1}</Label><Input id={`training-question-${index}`} maxLength={300} value={entry.question} onChange={(e) => setQuestions((rows) => rows.map((row, i) => i === index ? { ...row, question: e.target.value } : row))} />
        <Label htmlFor={`training-answer-${index}`}>Approved answer {index + 1}</Label><Textarea id={`training-answer-${index}`} maxLength={1500} value={entry.answer} onChange={(e) => setQuestions((rows) => rows.map((row, i) => i === index ? { ...row, answer: e.target.value } : row))} />
        <Button type="button" variant="ghost" onClick={() => setQuestions((rows) => rows.filter((_, i) => i !== index))}>Remove question {index + 1}</Button>
      </div>)}
      <div className="space-y-3 rounded-xl bg-muted p-4"><Label htmlFor="new-training-question">New guest question</Label><Input id="new-training-question" maxLength={300} value={question} onChange={(e) => setQuestion(e.target.value)} />
        <Label htmlFor="new-training-answer">New approved answer</Label><Textarea id="new-training-answer" maxLength={1500} value={answer} onChange={(e) => setAnswer(e.target.value)} />
        <Button type="button" variant="outline" disabled={!question.trim() || !answer.trim() || questions.length >= 50} onClick={() => { setQuestions((rows) => [...rows, { question: question.trim(), answer: answer.trim() }]); setQuestion(""); setAnswer(""); }}>Add training answer</Button>
        <p className="text-xs text-muted-foreground">{questions.length}/50 answers. Add the answer to the list, then save below.</p>
      </div>
    </section>
    <div className="flex flex-wrap items-center gap-3"><Button disabled={!dirty || mutation.isPending || questions.some((entry) => !entry.question.trim() || !entry.answer.trim())} onClick={() => mutation.mutate()}>{mutation.isPending ? "Saving…" : "Save AI training"}</Button><span className="text-xs text-muted-foreground">{dirty ? "Unsaved changes" : "No unsaved changes"} · Saved changes appear in History.</span></div>
    <section className="border-t pt-5"><h3 className="font-semibold">Check the quality after saving</h3><p className="mt-2 text-sm text-muted-foreground">Use the restaurant’s AI receptionist test before relying on new guidance. Try an undecided customer, a size change, an allergy question and an order outside opening hours. Check the answer and full order read-back; a saved instruction is not proof the AI will answer correctly.</p></section>
  </div>;
}