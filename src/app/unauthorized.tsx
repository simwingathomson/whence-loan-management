import Link from "next/link";

export default function UnauthorizedPage() {
  return (
    <main>
      <h1>Sign in required</h1>
      <p>Please sign in with the owner account to continue.</p>
      <Link href="/login">Sign in</Link>
    </main>
  );
}
