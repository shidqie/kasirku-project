import { ReactNode } from "react";
import { Modal } from "./Modal";

interface FormSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}

export function FormSheet({ open, onClose, title, children }: FormSheetProps) {
  return (
    <Modal open={open} onClose={onClose} title={title}>
      {children}
    </Modal>
  );
}
