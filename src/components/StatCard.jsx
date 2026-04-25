export default function StatCard({ icon: Icon, label, value, hint, accent = "primary" }) {
  const accentMap = {
    primary: "from-primary/20 to-primary/5 text-primary border-primary/30",
    secondary: "from-secondary/20 to-secondary/5 text-secondary border-secondary/30",
    warning: "from-warning/20 to-warning/5 text-warning border-warning/30",
    success: "from-success/20 to-success/5 text-success border-success/30",
  };
  return (
    <div className="glass-card p-5 relative overflow-hidden group">
      <div className={`absolute -top-8 -right-8 w-24 h-24 rounded-full bg-gradient-to-br ${accentMap[accent]} blur-2xl opacity-50 group-hover:opacity-80 transition-opacity`} />
      <div className="relative">
        <div className={`w-10 h-10 rounded-lg bg-gradient-to-br ${accentMap[accent]} border flex items-center justify-center mb-3`}>
          <Icon className="w-5 h-5" />
        </div>
        <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium">{label}</div>
        <div className="font-display text-2xl font-bold mt-1">{value}</div>
        {hint && <div className="text-xs text-muted-foreground mt-1">{hint}</div>}
      </div>
    </div>
  );
}
