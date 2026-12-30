import * as Primitive from "@radix-ui/react-alert-dialog";
import type { ComponentProps } from "react";

// Adapted from shadcn/ui's Radix Alert Dialog to use Stay's Tailwind styles.
// https://ui.shadcn.com/docs/components/radix/alert-dialog
export const AlertDialog = Primitive.Root;
export const AlertDialogTrigger = Primitive.Trigger;
export const AlertDialogCancel = Primitive.Cancel;

export function AlertDialogContent(props: ComponentProps<typeof Primitive.Content>) {
  return (
    <Primitive.Portal>
      <Primitive.Overlay className="fixed inset-0 z-50 bg-black/50" />
      <Primitive.Content
        data-slot="alert-dialog-content"
        className="fixed top-1/2 left-1/2 z-50 grid w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 gap-4 rounded-2xl border border-stone-200 bg-white p-6 shadow-lg"
        {...props}
      />
    </Primitive.Portal>
  );
}

export function AlertDialogTitle(props: ComponentProps<typeof Primitive.Title>) {
  return <Primitive.Title className="text-lg font-semibold" {...props} />;
}

export function AlertDialogDescription(props: ComponentProps<typeof Primitive.Description>) {
  return <Primitive.Description className="text-sm text-stone-600" {...props} />;
}
