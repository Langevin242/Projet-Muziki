export function canOpenApiModule(context, view) {
  if (!context?.accessToken || view !== "president") return true;
  return context.role === "president";
}
