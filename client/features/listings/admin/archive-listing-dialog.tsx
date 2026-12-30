import { useState } from "react";
import { useFetcher } from "react-router-dom";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogTitle, AlertDialogTrigger } from "../../../components/ui/alert-dialog.tsx";
import { Button } from "../../../components/ui/index.ts";
import type { manageListing } from "../listing.data.ts";
import { secondaryButton } from "./editor-styles.ts";

export function ArchiveListingDialog() {
  const [open, setOpen] = useState(false);
  const archive = useFetcher<typeof manageListing>();
  const saving = archive.state !== "idle";

  return (
    <AlertDialog open={open} onOpenChange={(nextOpen) => { if (!saving) setOpen(nextOpen); }}>
      <AlertDialogTrigger className={`${secondaryButton} min-h-11 text-red-800`}>Archive listing</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogTitle>Archive this hotel listing?</AlertDialogTitle>
        <AlertDialogDescription>
          Guests can still see their existing bookings. The hotel will leave public search and stop accepting new reservations.
        </AlertDialogDescription>
        {!saving && archive.data?.error && <p role="alert" className="text-sm text-red-800">{archive.data.error}</p>}
        <archive.Form method="post" className="flex flex-wrap justify-end gap-2">
          <input type="hidden" name="intent" value="archive" />
          <AlertDialogCancel className={`${secondaryButton} min-h-11`} disabled={saving}>Cancel</AlertDialogCancel>
          <Button type="submit" className="min-h-11 cursor-pointer rounded-lg bg-red-800 px-4 text-sm font-semibold text-white hover:bg-red-900 disabled:opacity-60" disabled={saving}>
            {saving ? "Archiving…" : "Archive listing"}
          </Button>
        </archive.Form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
