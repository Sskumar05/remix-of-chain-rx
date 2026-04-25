import { Link } from "react-router-dom";
import { Pill, Home } from "lucide-react";

const NotFound = () => (
  <div className="min-h-screen flex items-center justify-center px-4">
    <div className="text-center max-w-md">
      <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-primary to-secondary flex items-center justify-center mx-auto mb-6 glow-primary">
        <Pill className="w-8 h-8 text-primary-foreground" />
      </div>
      <div className="font-display text-7xl font-bold gradient-text">404</div>
      <h1 className="font-display text-2xl font-bold mt-3">Page not found</h1>
      <p className="text-muted-foreground mt-2">This route doesn't exist on the chain.</p>
      <Link to="/" className="mt-6 inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-primary text-primary-foreground font-semibold">
        <Home className="w-4 h-4" /> Back to home
      </Link>
    </div>
  </div>
);

export default NotFound;
