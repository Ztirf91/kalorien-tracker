import { handleTabelle } from '../server/tabelle.js';

export function POST(request: Request) {
  return handleTabelle(request);
}
