import { BriefReadyApp } from "@/components/BriefReadyApp";
import { Header } from "@/components/Header";

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <BriefReadyApp />
    </div>
  );
}
