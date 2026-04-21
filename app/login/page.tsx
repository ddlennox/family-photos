import { Suspense } from "react";
import LoginForm from "./LoginForm";

// Suspense boundary is required because LoginForm reads `?next=` via
// useSearchParams, which forces CSR bailout during prerender.
export default function LoginPage() {
  return (
    <main className="min-h-screen flex items-center justify-center px-6 bg-paper">
      <Suspense fallback={null}>
        <LoginForm />
      </Suspense>
    </main>
  );
}
