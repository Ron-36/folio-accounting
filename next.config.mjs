export default process.env.FOLIO_STATIC === "1"
  ? { output: "export", images: { unoptimized: true } }
  : {};
