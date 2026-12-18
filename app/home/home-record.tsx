// Home's Dojo Record line: the career stamp (linking to the record in the Collection) and any waiting Booster Tickets.
import { BoosterTicketNote, CareerStamp } from "../career/career-stamp";
import "./home-folder.css";

/**
 * The Dojo Record said once (design.md §3): Home shows the shared career stamp, which links to the record in the
 * Collection, and the Booster Ticket note only while tickets wait.
 */
export function HomeRecord() {
  return <div className="home-record">
    <BoosterTicketNote />
    <CareerStamp />
  </div>;
}
