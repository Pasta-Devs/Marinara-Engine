// ──────────────────────────────────────────────
// Modal: Import Persona (shares the unified card importer with Characters)
// ──────────────────────────────────────────────
import { ImportCharacterModal } from "./ImportCharacterModal";

interface Props {
  open: boolean;
  onClose: () => void;
}

export function ImportPersonaModal({ open, onClose }: Props) {
  return <ImportCharacterModal open={open} onClose={onClose} library="persona" />;
}
