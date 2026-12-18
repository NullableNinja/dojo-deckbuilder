// The Job Board as Home's first paint reads it: today's postings and what is done, from the postings slice
// (app/data/job-board-postings.json, generated from content/job-board.json by npm run game:generate) instead of the
// full board file, whose briefs only the Job Board page shows. The rotation is the page's own (app/today/job-rotation.ts)
// over the same contracts in the same order, so Home counts exactly the contracts the page posts.
import postings from "../data/job-board-postings.json" with { type: "json" };
import contractDropIns from "#drop-ins/job-board";
import { mergeById } from "../../engine/content/drop-ins.mjs";
import { jobRotation, type Posting } from "./job-rotation.ts";

const CONTRACTS = mergeById(postings.contracts, contractDropIns) as Posting[];

export const { boardFor, completedOn } = jobRotation(CONTRACTS, Object.keys(postings.tiers), postings.board.inTrayDays);
