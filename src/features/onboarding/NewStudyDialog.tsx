import { useState } from 'react';
import { useApp } from '@/store/useApp';
import { useUi } from '@/store/useUi';
import { Button, Input, Label } from '@/ui/controls';
import { Modal } from '@/ui/overlays';

export function NewStudyDialog() {
  const open = useUi((s) => s.newStudyOpen);
  const setOpen = useUi((s) => s.setNewStudyOpen);
  const setAddVarOpen = useUi((s) => s.setAddVarOpen);
  const createBlank = useApp((s) => s.createBlank);
  const [name, setName] = useState('');
  const submit = async () => {
    await createBlank(name.trim() || 'Untitled study');
    setName('');
    setOpen(false);
    // Straight into defining the first variable
    setTimeout(() => setAddVarOpen(true), 50);
  };
  return (
    <Modal open={open} onOpenChange={setOpen} title="New study" width={420}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <Label htmlFor="study-name">Name</Label>
        <Input
          id="study-name"
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Sleep study 2026"
          autoComplete="off"
        />
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button type="submit" variant="primary">
            Create study
          </Button>
        </div>
      </form>
    </Modal>
  );
}
