/** Prints the QR grids for evals/draw_qr.py. */
import encode from "qr";
import { QR_CASES } from "./qr.ts";

process.stdout.write(JSON.stringify(Object.fromEntries(QR_CASES.map((c) => [c.input.replace(".png", ""), encode(c.payload, "raw", { ecc: "medium", border: 4 })]))));
