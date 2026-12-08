import VerificationGatePage from "../components/VerificationGatePage";
import EdgeWasmPanel from "../components/EdgeWasmPanel";

export default function EdgeVerifyPage({ apiKey }) {
  return <div className="space-y-8"><EdgeWasmPanel /><VerificationGatePage gate="edge" apiKey={apiKey} /></div>;
}
