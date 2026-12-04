import { FileText, Trash2 } from "lucide-react";
import { useState } from "react";
import { useCustomerNotes, useSaveCustomerNotes } from "../../hooks/use-data";
import { Button, Card } from "../ui";

export function CustomerNotes({ customerId }: { customerId: string }) {
  const { data: notes = [] } = useCustomerNotes(customerId);
  const saveNote = useSaveCustomerNotes(customerId);
  const [body, setBody] = useState("");
  const addNote = () => {
    const text = body.trim();
    if (!text) return;
    saveNote.mutate({ type: "add", body: text });
    setBody("");
  };

  return (
    <Card className="notes-card">
      <div className="notes-heading">
        <div>
          <span className="notes-icon">
            <FileText />
          </span>
          <div>
            <h2>Customer notes</h2>
            <p>
              Keep internal context and follow-ups attached to this customer.
            </p>
          </div>
        </div>
        <span>
          {notes.length} {notes.length === 1 ? "note" : "notes"}
        </span>
      </div>
      <div className="note-composer">
        <textarea
          aria-label="Customer note"
          value={body}
          onChange={(event) => setBody(event.target.value)}
          onKeyDown={(event) => {
            if ((event.metaKey || event.ctrlKey) && event.key === "Enter")
              addNote();
          }}
          placeholder="Add a note about this customer…"
        />
        <div>
          <span>Internal only · Press ⌘ Enter to save</span>
          <Button onClick={addNote} disabled={!body.trim()}>
            Add note
          </Button>
        </div>
      </div>
      <div className="notes-list">
        {notes.length ? (
          notes.map((note) => (
            <article className="note-item" key={note.id}>
              <div className="note-avatar">NS</div>
              <div>
                <div className="note-meta">
                  <b>{note.author}</b>
                  <time dateTime={note.createdAt}>
                    {new Intl.DateTimeFormat("en-CA", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    }).format(new Date(note.createdAt))}
                  </time>
                </div>
                <p>{note.body}</p>
              </div>
              <button
                aria-label="Delete note"
                title="Delete note"
                onClick={() => saveNote.mutate({ type: "delete", id: note.id })}
              >
                <Trash2 />
              </button>
            </article>
          ))
        ) : (
          <div className="notes-empty">
            <FileText />
            <div>
              <b>No notes yet</b>
              <span>
                Add important context, preferences, or follow-up reminders.
              </span>
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}
