import { ModeToggle } from "@/components/ui/theme-toggle";

export default function Home() {
  return (
    <div className="flex items-center gap-4 p-4">
      <h1>Hello World</h1>
      <ModeToggle />
    </div>
  );
}
