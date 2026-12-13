// POST: drafting help for the request form: draft a flyer's fields, or check one (D-070). Under
// /api/requests, so the same sign-in covers it; a fixed name wins over the [id] route.
import { handle, assist } from '../../../request-app/app.mjs';

export const onRequestPost = handle(assist);
