import type { ReactNode } from "react";
import { Modal } from "./Modal";

interface FormSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
}

export function FormSheet({
  open,
  onClose,
  title,
  description,
  children,
  footer,
}: FormSheetProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      footer={footer}
    >
      {children}
    </Modal>
  );
}
