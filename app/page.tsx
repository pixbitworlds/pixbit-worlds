export default function Home() {
  return (
    <main className="grid min-h-dvh place-items-center px-6 py-16 text-center">
      <div>
        <h1 className="font-pixel text-3xl text-bitcoin-orange sm:text-5xl">
          PIXBIT WORLDS
        </h1>
        <p className="mt-4 text-lg">WE BUILD WORLDS, ONE PIXEL AT A TIME.</p>
        <nav aria-label="Official contacts" className="mt-8 flex justify-center gap-6">
          <a className="underline" href="https://x.com/pixbitworlds">X</a>
          <a className="underline" href="https://t.me/pixbitworlds">Telegram</a>
          <a className="underline" href="mailto:pixbitworlds@gmail.com">Email</a>
        </nav>
      </div>
    </main>
  );
}
