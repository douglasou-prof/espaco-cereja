import Image from "next/image";

export function Logo({ className = "" }: { className?: string }) {
  return (
    <Image
      src="/logo.svg"
      alt="Igreja Adventista do Sétimo Dia"
      width={800}
      height={508}
      priority
      className={`h-auto w-full object-contain ${className}`}
    />
  );
}
