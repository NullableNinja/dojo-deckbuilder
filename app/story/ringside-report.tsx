// What a bout watched in Ringside paid (bug hunt, owner path item 2): the mat's payroll slip in a sheet that goes back
// to the board. Loaded only when "See the report" is pressed, so the slip's styles stay out of the reel's bundle.
import { PayrollReceipt } from "../career/career-payroll";
import { FileSheet } from "../ui/file-sheet";
import type { Payroll } from "../career/career.ts";

export default function RingsideReport({ payroll, onClose }: { payroll: Payroll; onClose: () => void }) {
  return <FileSheet open title="How it adds up" eyebrow="Department payroll · Form PF-1" doneLabel="Back to the board" donePrimary onClose={onClose}>
    <PayrollReceipt payroll={payroll} startDelay={0} ceremony={false} />
  </FileSheet>;
}
