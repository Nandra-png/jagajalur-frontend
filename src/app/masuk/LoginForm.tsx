"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { TextField } from "@/components/ui/Field";
import styles from "./LoginForm.module.css";

export interface LoginFormProps {
  gateCount: number;
  pendingCount: number;
  nextPath: string;
}

export function LoginForm({
  gateCount,
  pendingCount,
  nextPath,
}: LoginFormProps) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const emailRef = useRef<HTMLInputElement | null>(null);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");

    if (!email.trim() || !password) {
      setError("Isi email dan kata sandi.");
      emailRef.current?.focus();
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });

      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          detail?: string;
        } | null;
        setError(body?.detail ?? "Email atau kata sandi tidak cocok.");
        emailRef.current?.focus();
        return;
      }

      // Only allow known in-app prefixes: "/\evil.com" and "/%09/evil.com"
      // both pass a naive startsWith("/") check.
      const ALLOWED_PREFIXES = ["/papan/", "/rombongan/", "/k/", "/a/", "/kartu", "/dampak"];
      const safeNext =
        nextPath.startsWith("/") &&
        !nextPath.startsWith("//") &&
        !nextPath.startsWith("/\\") &&
        ALLOWED_PREFIXES.some((p) => nextPath === p || nextPath.startsWith(p))
          ? nextPath
          : "/papan/SMR";
      router.push(safeNext);
      router.refresh();
    } catch {
      setError("Tidak dapat terhubung ke server. Periksa koneksi lalu coba lagi.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card className={styles.card}>
      <h1>Masuk pengelola gerbang</h1>
      <p className={styles.fact}>
        {gateCount} gerbang terdaftar · {pendingCount} perlu diperiksa hari
        ini
      </p>

      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        <TextField
          id="login-email"
          label="Email"
          type="email"
          name="email"
          autoComplete="username"
          spellCheck={false}
          placeholder="pengelola.uji@jagajalur.test…"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (error) setError("");
          }}
        />
        <TextField
          id="login-password"
          label="Kata sandi"
          type="password"
          name="password"
          autoComplete="current-password"
          placeholder="Masukkan kata sandi…"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            if (error) setError("");
          }}
        />

        {error ? (
          <p className={styles.formError} role="alert">
            {error}
          </p>
        ) : null}

        <Button type="submit" width="full" loading={submitting}>
          Masuk ke papan
        </Button>
      </form>

      <p className={styles.footnote}>
        Akun uji untuk demo. Kredensial diberikan terpisah oleh panitia, tidak
        ditampilkan di halaman ini.
      </p>
    </Card>
  );
}
