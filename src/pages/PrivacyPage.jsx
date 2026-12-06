export default function PrivacyPage() {
  return (
    <section className="-mx-6 -my-10 min-h-[calc(100vh-14rem)] bg-[#0F1420] px-6 py-12 text-white">
      <div className="mx-auto max-w-3xl">
        <p className="font-display text-xs uppercase tracking-[0.2em] text-sky-300">Legal</p>
        <h1 className="mt-3 font-display text-4xl font-semibold">Privacy Policy</h1>
        <p className="mt-3 text-sm text-white/60">Effective December 5, 2026</p>
        <div className="mt-8 space-y-6 text-sm leading-relaxed text-white/75">
          <p>Aspects Media Group LLC operates ClearCheck™ and ARKHEIA 7™ services. Questions or privacy requests may be sent to <a className="underline" href="mailto:admin@aspectsmediagroup.com">admin@aspectsmediagroup.com</a>.</p>
          <p>ClearCheck™ masks account numbers in the browser before submission. Submitted name, email if provided, optional SSN last four, jurisdiction, and account details are used to run the requested consistency checks and return the associated verification record.</p>
          <p>A server-issued anonymous owner capability is kept in first-party local browser storage, separately from account inputs, and sent only in an authorization header. It links this browser to its private reports, orders, and billing access. Anyone using the same browser profile can use that access. Clearing storage or changing browsers does not transfer purchases; do not share the capability or include it in support messages.</p>
          <p>Stripe handles checkout. A trial checkout return value is removed from the address bar before application resources load and exchanged once in a request body; it is not saved as ongoing authentication. Raw Stripe session/customer identifiers are not displayed in your order list. Initial navigation still reaches the hosting provider; hosting and proxy log controls are part of deployment privacy configuration.</p>
          <p>We do not use ClearCheck™ or ARKHEIA 7™ outputs as a determination of creditworthiness, legal rights, financial suitability, tax status, or eligibility. The service may process operational logs and payment information needed to provide, secure, and support the service.</p>
          <p>Do not submit data you are not authorized to provide. For questions about collection, use, retention, or deletion of information, contact Aspects Media Group LLC at the email above.</p>
        </div>
      </div>
    </section>
  );
}
