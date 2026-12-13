import { redirect } from "next/navigation";

// ID gerbang di backend berupa angka; halaman default diarahkan ke gate 1.
export default function PapanIndexPage() {
  redirect("/papan/1");
}
