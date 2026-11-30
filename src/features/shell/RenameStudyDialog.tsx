import { useEffect, useRef, useState } from 'react';
import { updateStudyInfo } from '@/model/ops';
import { useApp } from '@/store/useApp';
import { useUi } from '@/store/useUi';
import { Button, Input, Label } from '@/ui/controls';
import { Modal } from '@/ui/overlays';

/** Rename the open study and edit its description (shown at the top of the PDF report). */
export function RenameStudyDialog() {
  const open = useUi((s) => s.renameOpen);
  const setOpen = useUi((s) => s.setRenameOpen);
  const study = useApp((s) => s.study);
  const commit = useApp((s) => s.commit);
  const showToast = useApp((s) => s.showToast);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open || !study) return;
    setName(study.name);
    setDescription(study.description ?? '');
    // select the whole name so typing replaces it
    requestAnimationFrame(() => nameRef.current?.select());
    // only when the dialog opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!study) return null;
  const save = () => {
    const before = study.name;
    commit((s) => updateStudyInfo(s, { name, description }));
    setOpen(false);
    const after = name.trim() || before;
    if (after !== before) showToast({ message: `Renamed to “${after}”` });
  };

  return (
    <Modal open={open} onOpenChange={setOpen} title="Rename study" width={440}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <Label htmlFor="rename-study">Name</Label>
        <Input
          id="rename-study"
          ref={nameRef}
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoComplete="off"
          enterKeyHint="done"
        />
        <div className="mt-4">
          <Label htmlFor="study-description">Description (optional)</Label>
          <textarea
            id="study-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            onKeyDown={(e) => {
              // Enter saves, Shift+Enter adds a new line
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                save();
              }
            }}
            rows={3}
            placeholder="What the study is about, who took part and when. Shown at the top of the PDF report."
            className="w-full resize-y rounded border border-line bg-bg px-2.5 py-1.5 text-sm text-fg outline-none placeholder:text-fg-3 hover:border-line-strong focus:border-accent focus:ring-2 focus:ring-[var(--sel)]"
          />
          <p className="mt-1 text-2xs text-fg-3">Enter saves · Shift+Enter for a new line</p>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" data-testid="rename-save">
            Save
          </Button>
        </div>
      </form>
    </Modal>
  );
}
