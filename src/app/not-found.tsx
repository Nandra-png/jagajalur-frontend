import Link from "next/link";
import { AppShell } from "@/components/domain/AppShell";
import { Card } from "@/components/ui/Card";

export default function NotFoundPage() {
  return (
    <AppShell>
      <Card
        density="spacious"
        style={{
          maxWidth: 480,
          width: "100%",
          margin: "24px auto 0",
          display: "flex",
          flexDirection: "column",
          gap: 12,
        }}
      >
        <h1>Halaman tidak ditemukan</h1>
        <p className="muted">
          Tautan yang Anda buka tidak tersedia atau kode gerbang/kartu tidak
          terdaftar.
        </p>
        <Link href="/papan/SMR">Buka Papan Gerbang</Link>
      </Card>
    </AppShell>
  );
}
