"use client";

import { createAuthClient } from "better-auth/react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

const client = createAuthClient();
const field = "w-full rounded border bg-white p-2";
const button = "rounded bg-[#414a34] px-4 py-2 text-white disabled:opacity-50";

export function SignOutButton() {
  const router = useRouter();
  const [error, setError] = useState("");

  async function signOut() {
    setError("");

    try {
      const result = await client.signOut();

      if (result.error) throw result.error;

      router.replace("/login");
      router.refresh();
    } catch {
      setError("Chưa đăng xuất được. Hãy thử lại.");
    }
  }

  return (
    <div>
      <button className={button} type="button" onClick={signOut}>
        Đăng xuất
      </button>
      <p role="status">{error}</p>
    </div>
  );
}

export function AccountForm() {
  const router = useRouter();
  const [register, setRegister] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");

    setBusy(true);
    setMessage("");

    try {
      const result = register
        ? await client.signUp.email({
            name: String(form.get("name") ?? "").trim(),
            email,
            password,
          })
        : await client.signIn.email({ email, password });

      if (result.error) {
        setMessage(
          register
            ? "Chưa tạo được tài khoản. Kiểm tra thông tin hoặc thử email khác."
            : "Chưa đăng nhập được. Kiểm tra email và mật khẩu.",
        );
        return;
      }

      if (register) {
        setRegister(false);
        setMessage("Hãy đăng nhập bằng email và mật khẩu bạn vừa nhập.");
        return;
      }

      router.replace("/");
      router.refresh();
    } catch {
      setMessage("Lỗi kết nối. Thử lại sau.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-md space-y-4 px-5 py-12">
      <h1 className="text-3xl font-semibold">
        {register ? "Đăng ký" : "Đăng nhập"}
      </h1>

      <form
  method="post"
  action="/login"
  className="space-y-3"
  onSubmit={submit}
>
        {register && (
          <label className="block">
            Họ tên
            <input
              className={field}
              name="name"
              autoComplete="name"
              required
              maxLength={100}
            />
          </label>
        )}

        <label className="block">
          Email
          <input
            className={field}
            name="email"
            type="email"
            autoComplete="email"
            required
          />
        </label>

        <label className="block">
          Mật khẩu
          <input
            className={field}
            name="password"
            type="password"
            autoComplete={register ? "new-password" : "current-password"}
            minLength={12}
            maxLength={128}
            required
          />
        </label>

        <button className={button} type="submit" disabled={busy}>
          {busy
            ? "Đang xử lý…"
            : register
              ? "Tạo tài khoản"
              : "Đăng nhập"}
        </button>
      </form>

      <p role="status">{message}</p>

      <button
        className="underline"
        type="button"
        disabled={busy}
        onClick={() => {
          setRegister(!register);
          setMessage("");
        }}
      >
        {register ? "Tôi đã có tài khoản" : "Tạo tài khoản mới"}
      </button>
    </main>
  );
}