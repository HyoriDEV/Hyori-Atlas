export function WardrobeHead({ url }: { url: string }) {
  const style = { backgroundImage: "url(" + url + ")", backgroundSize: "800% 800%" };
  return (
    <span
      aria-hidden
      className="relative block size-10 shrink-0 rounded-md [image-rendering:pixelated]"
      style={{ ...style, backgroundPosition: "14.2857% 14.2857%" }}
    >
      <span
        className="absolute inset-0 rounded-md"
        style={{ ...style, backgroundPosition: "71.4286% 14.2857%" }}
      />
    </span>
  );
}
