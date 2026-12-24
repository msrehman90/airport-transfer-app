export function PageIntro({ title, text }: { title: string; text: string }) {
  return (
    <div className="mb-8 max-w-2xl">
      <h1 className="heading-lux text-4xl sm:text-5xl">{title}</h1>
      <p className="mt-3 text-lg text-ivory-dim">{text}</p>
    </div>
  );
}
