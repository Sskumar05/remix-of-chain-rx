export const formatDate = (iso) => {
  if (!iso) return "—";
  const d = new Date(iso);
  return d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
};

export const statusClass = (status) => {
  const map = {
    "Pending": "bg-warning/15 text-warning border-warning/30",
    "Approved": "bg-secondary/20 text-secondary border-secondary/40",
    "Shipped": "bg-primary/15 text-primary border-primary/30",
    "Received": "bg-success/15 text-success border-success/30",
    "Rejected": "bg-destructive/15 text-destructive border-destructive/30",
    "Waiting for stock": "bg-warning/15 text-warning border-warning/30",
    "Fulfilled": "bg-success/15 text-success border-success/30",
  };
  return map[status] || "bg-muted text-muted-foreground border-border";
};
