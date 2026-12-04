import { Suspense } from "react";
import { EmailVerificationForm } from "@/components/EmailVerificationForm";

type VerifyEmailPageProps = {
  searchParams: Promise<{
    token?: string | string[];
    email?: string | string[];
    send?: string | string[];
  }>;
};

function firstValue(value?: string | string[]) {
  return Array.isArray(value) ? value[0] : value;
}

export default function VerifyEmailPage({
  searchParams,
}: VerifyEmailPageProps) {
  return (
    <div className="container max-w-lg py-3 sm:py-8">
      <Suspense
        fallback={
          <p className="card-surface p-5 text-sm text-[var(--muted)]">
            Загружаем подтверждение…
          </p>
        }
      >
        <EmailVerificationContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function EmailVerificationContent({
  searchParams,
}: VerifyEmailPageProps) {
  const params = await searchParams;

  return (
    <EmailVerificationForm
      token={firstValue(params.token) ?? ""}
      initialEmail={firstValue(params.email) ?? ""}
      sendFailed={firstValue(params.send) === "failed"}
    />
  );
}
