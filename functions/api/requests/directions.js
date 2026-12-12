// GET: the direction log, for admins. POST: mark entries reviewed, or ask for a rule refinement
// (D-070). Under /api/requests, so the same sign-in covers it.
import { handle, listDirections, updateDirections } from '../../../request-app/app.mjs';

export const onRequestGet = handle(listDirections);
export const onRequestPost = handle(updateDirections);
