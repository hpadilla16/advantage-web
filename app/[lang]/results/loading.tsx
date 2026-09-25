/** Shown while TSD answers a search (REQRAT can take a few seconds). */
export default function Loading() {
  return (
    <div className="wrap" style={{ paddingBlock: "32px 60px" }} aria-busy="true">
      <p className="sr" role="status">
        Loading · Cargando
      </p>
      <div className="skel" />
      <div className="skel" />
      <div className="skel" />
    </div>
  );
}
