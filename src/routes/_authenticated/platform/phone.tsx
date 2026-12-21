import { createFileRoute, Navigate } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/platform/phone")({
  component: () => <Navigate to="/platform/restaurants" replace />,
});
