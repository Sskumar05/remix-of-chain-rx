import { Link, useNavigate } from "react-router-dom";
import { useEffect, useState, useRef } from "react";
import AOS from "aos";
import {
  Truck,
  Building2,
  Store,
  ShieldCheck,
  Boxes,
  Stethoscope,
  ArrowRight,
  QrCode,
  Upload,
  Search,
  CheckCircle2,
  Menu,
  X,
} from "lucide-react";
import jsQR from "jsqr";
import toast from "react-hot-toast";

export default function Home() {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);
  const [isScanning, setIsScanning] = useState(false);
  const [manualBatchId, setManualBatchId] = useState("");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const scrollToSection = (e, href) => {
    e.preventDefault();
    const id = href.replace("#", "");
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    setMobileMenuOpen(false);
  };

  useEffect(() => {
    AOS.refreshHard?.();
  }, []);

  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setIsScanning(true);
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const context = canvas.getContext("2d");
        canvas.width = img.width;
        canvas.height = img.height;
        context.drawImage(img, 0, 0, img.width, img.height);
        const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(imageData.data, imageData.width, imageData.height);

        setIsScanning(false);
        if (code) {
          const url = code.data;
          const parts = url.split("/");
          const batchId = parts[parts.length - 1];
          if (batchId) {
            toast.success("QR Code Decoded!");
            navigate(`/verify/${batchId}`);
          } else {
            toast.error("Invalid QR Code content");
          }
        } else {
          toast.error("Could not find a valid QR code in this image");
        }
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
  };

  const navLinks = [
    { href: "#home", label: "Home" },
    { href: "#about", label: "About" },
    { href: "#features", label: "Features" },
    { href: "#how-it-works", label: "How It Works" },
    { href: "#portals", label: "Portals" },
    { href: "#verify", label: "Verify Medicine" },
  ];

  const portals = [
    {
      to: "/manufacturer-login",
      title: "Manufacturer",
      desc: "Register batches, approve and ship orders.",
      icon: Building2,
    },
    {
      to: "/distributor-login",
      title: "Distributor",
      desc: "Fulfill pharmacy orders, restock from manufacturer.",
      icon: Truck,
    },
    {
      to: "/pharmacy-login",
      title: "Pharmacy",
      desc: "Sell to customers with prescription compliance.",
      icon: Store,
    },
  ];

  const features = [
    {
      icon: ShieldCheck,
      title: "Immutable Provenance",
      desc: "Record important medicine-related activities on the blockchain.",
    },
    {
      icon: Stethoscope,
      title: "Prescription Integrity",
      desc: "Support prescription-related checks in the medicine workflow.",
    },
    {
      icon: Boxes,
      title: "FEFO Intelligent Shipping",
      desc: "Support First Expiry, First Out inventory allocation.",
    },
  ];

  const workflowSteps = [
    { title: "Pharmacy Requests", desc: "Pharmacy submits a medicine order to a distributor.", icon: Store },
    { title: "Distributor Reviews", desc: "Distributor reviews and approves the request.", icon: CheckCircle2 },
    { title: "Manufacturer Ships", desc: "Manufacturer dispatches verified batch stock.", icon: Building2 },
    { title: "Distributor Forwards", desc: "Distributor ships allocated stock to pharmacy.", icon: Truck },
    { title: "Pharmacy Sells", desc: "Pharmacy records sale and issues QR receipt.", icon: QrCode },
  ];

  return (
    <div className="min-h-screen bg-[#171717] text-[#FFFFFF] overflow-x-hidden selection:bg-[#4D6BFE]/30 selection:text-white">
      {/* Section 01 – Floating Pill Navbar */}
      <header className="sticky top-4 z-50 px-4 md:px-8">
        <nav className="max-w-6xl mx-auto rounded-full border border-[#383838] bg-[#202123]/90 backdrop-blur-xl px-4 md:px-6 h-16 flex items-center justify-between shadow-lg shadow-black/30">
          <a href="#home" className="flex items-center gap-3 shrink-0">
            <img src="/only_logo.png" alt="MediChain Logo" className="w-8 h-8 object-contain" />
            <span className="font-display font-bold text-lg tracking-tight text-[#FFFFFF]">MediChain</span>
          </a>

          <div className="hidden lg:flex items-center gap-1 text-sm">
            {navLinks.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={(e) => scrollToSection(e, item.href)}
                className="px-3 py-1.5 rounded-full text-[#A1A1AA] hover:text-[#FFFFFF] hover:bg-[#26282B] transition-colors font-medium"
              >
                {item.label}
              </a>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <Link
              to="/manufacturer-login"
              className="text-xs md:text-sm font-semibold px-4 md:px-5 py-2 rounded-full bg-[#4D6BFE] text-[#FFFFFF] hover:bg-[#7C91FF] transition-colors"
            >
              Portal Access
            </Link>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label="Toggle navigation menu"
              className="lg:hidden p-2 rounded-full border border-[#383838] bg-[#26282B] text-[#A1A1AA] hover:text-[#FFFFFF]"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </nav>

        {mobileMenuOpen && (
          <div className="lg:hidden max-w-6xl mx-auto mt-2 rounded-2xl border border-[#383838] bg-[#202123]/95 backdrop-blur-xl p-4 flex flex-col gap-1 shadow-xl">
            {navLinks.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={(e) => scrollToSection(e, item.href)}
                className="px-4 py-2.5 rounded-xl text-sm font-medium text-[#A1A1AA] hover:text-[#FFFFFF] hover:bg-[#26282B] transition-colors"
              >
                {item.label}
              </a>
            ))}
          </div>
        )}
      </header>

      {/* Section 02 – Centered Hero */}
      <section id="home" className="scroll-mt-24 relative pt-20 pb-24 md:pt-28 md:pb-32 px-4 md:px-8 border-b border-[#383838]/60">
        <div className="absolute inset-0 -z-10 pointer-events-none overflow-hidden">
          <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-[640px] h-[360px] rounded-full bg-[#4D6BFE]/10 blur-[120px]" />
        </div>
        <div className="max-w-4xl mx-auto text-center" data-aos="fade-up" data-aos-duration="700">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-[#383838] bg-[#202123] text-[#7C91FF] text-xs font-semibold tracking-wide mb-8">
            <span className="w-2 h-2 rounded-full bg-[#4D6BFE]" />
            Blockchain Pharmaceutical Platform
          </div>
          <h1 className="font-display text-4xl sm:text-5xl md:text-6xl font-bold tracking-tight leading-[1.1] text-[#FFFFFF] mb-6">
            Medicine Safety.{" "}
            <span className="bg-gradient-to-r from-[#4D6BFE] to-[#7C91FF] bg-clip-text text-transparent">
              Powered by Blockchain.
            </span>
          </h1>
          <p className="text-base md:text-lg text-[#A1A1AA] max-w-2xl mx-auto mb-10 leading-relaxed">
            Transparency and traceability across the pharmaceutical supply chain.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <a
              href="#verify"
              onClick={(e) => scrollToSection(e, "#verify")}
              className="px-7 py-3.5 rounded-xl bg-[#4D6BFE] text-[#FFFFFF] font-semibold hover:bg-[#7C91FF] transition-colors inline-flex items-center gap-2"
            >
              <ShieldCheck className="w-4 h-4" />
              Verify Medicine
            </a>
            <a
              href="#portals"
              onClick={(e) => scrollToSection(e, "#portals")}
              className="px-7 py-3.5 rounded-xl bg-[#26282B] border border-[#383838] text-[#FFFFFF] font-semibold hover:border-[#4D6BFE] transition-colors inline-flex items-center gap-2"
            >
              Explore Portals
              <ArrowRight className="w-4 h-4 text-[#7C91FF]" />
            </a>
          </div>
        </div>
      </section>

      {/* Section 03 – About MediChain */}
      <section id="about" className="scroll-mt-24 py-20 md:py-24 px-4 md:px-8 bg-[#202123] border-b border-[#383838]/60">
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
          <div data-aos="fade-up">
            <div className="text-xs font-semibold uppercase tracking-widest text-[#7C91FF] mb-3">
              About MediChain
            </div>
            <h2 className="font-display text-3xl md:text-4xl font-bold tracking-tight text-[#FFFFFF] mb-5">
              Building Trust in Every Step of the Medicine Journey
            </h2>
            <p className="text-[#A1A1AA] leading-relaxed mb-8">
              MediChain is a blockchain-enabled pharmaceutical supply chain platform designed to improve
              transparency and traceability in medicine distribution. It connects manufacturers, distributors,
              and pharmacies through a digital tracking system, recording important medicine-related activities
              on the blockchain.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {["Medicine Traceability", "Blockchain Transparency", "Authenticity Verification"].map((point) => (
                <div
                  key={point}
                  className="rounded-xl border border-[#383838] bg-[#26282B] px-4 py-3 flex items-center gap-2.5"
                >
                  <CheckCircle2 className="w-4 h-4 text-[#4D6BFE] shrink-0" />
                  <span className="text-xs font-semibold text-[#FFFFFF]">{point}</span>
                </div>
              ))}
            </div>
          </div>

          <div
            data-aos="fade-left"
            className="rounded-2xl border border-[#383838] bg-[#26282B] p-8 relative overflow-hidden"
          >
            <div className="grid grid-cols-2 gap-4">
              <div className="rounded-xl border border-[#383838] bg-[#171717] p-5">
                <Building2 className="w-6 h-6 text-[#4D6BFE] mb-3" />
                <div className="text-sm font-semibold text-[#FFFFFF]">Manufacturers</div>
                <div className="text-xs text-[#A1A1AA] mt-1">Batch registration &amp; dispatch</div>
              </div>
              <div className="rounded-xl border border-[#383838] bg-[#171717] p-5">
                <Truck className="w-6 h-6 text-[#7C91FF] mb-3" />
                <div className="text-sm font-semibold text-[#FFFFFF]">Distributors</div>
                <div className="text-xs text-[#A1A1AA] mt-1">Verified transit &amp; allocation</div>
              </div>
              <div className="rounded-xl border border-[#383838] bg-[#171717] p-5">
                <Store className="w-6 h-6 text-[#4D6BFE] mb-3" />
                <div className="text-sm font-semibold text-[#FFFFFF]">Pharmacies</div>
                <div className="text-xs text-[#A1A1AA] mt-1">Controlled dispensing &amp; receipts</div>
              </div>
              <div className="rounded-xl border border-[#383838] bg-[#171717] p-5">
                <QrCode className="w-6 h-6 text-[#7C91FF] mb-3" />
                <div className="text-sm font-semibold text-[#FFFFFF]">Patients</div>
                <div className="text-xs text-[#A1A1AA] mt-1">Public batch &amp; QR lookup</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 04 – Key Features */}
      <section id="features" className="scroll-mt-24 py-20 md:py-24 px-4 md:px-8 border-b border-[#383838]/60">
        <div className="max-w-6xl mx-auto">
          <div className="text-center max-w-2xl mx-auto mb-14" data-aos="fade-up">
            <div className="text-xs font-semibold uppercase tracking-widest text-[#7C91FF] mb-3">
              Key Features
            </div>
            <h2 className="font-display text-3xl md:text-4xl font-bold tracking-tight text-[#FFFFFF]">
              Powerful Features. Trusted Tracking.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {features.map((f, i) => (
              <div
                key={f.title}
                data-aos="fade-up"
                data-aos-delay={i * 80}
                className="rounded-2xl border border-[#383838] bg-[#26282B] p-7 hover:border-[#4D6BFE]/60 transition-colors"
              >
                <div className="w-11 h-11 rounded-xl bg-[#4D6BFE]/15 border border-[#4D6BFE]/30 flex items-center justify-center mb-5">
                  <f.icon className="w-5 h-5 text-[#4D6BFE]" />
                </div>
                <h3 className="font-display text-lg font-bold text-[#FFFFFF] mb-2">{f.title}</h3>
                <p className="text-sm text-[#A1A1AA] leading-relaxed">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Section 05 – How It Works */}
      <section id="how-it-works" className="scroll-mt-24 py-20 md:py-24 px-4 md:px-8 bg-[#202123] border-b border-[#383838]/60">
        <div className="max-w-6xl mx-auto">
          <div className="text-center max-w-2xl mx-auto mb-14" data-aos="fade-up">
            <div className="text-xs font-semibold uppercase tracking-widest text-[#7C91FF] mb-3">
              Supply Chain Lifecycle
            </div>
            <h2 className="font-display text-3xl md:text-4xl font-bold tracking-tight text-[#FFFFFF]">
              How MediChain Works
            </h2>
          </div>

          <div className="relative grid grid-cols-1 md:grid-cols-5 gap-6">
            {workflowSteps.map((step, i) => (
              <div
                key={step.title}
                data-aos="fade-up"
                data-aos-delay={i * 70}
                className="relative rounded-2xl border border-[#383838] bg-[#26282B] p-6 flex flex-col items-start md:items-center md:text-center"
              >
                <div className="flex items-center gap-3 md:flex-col md:gap-2 mb-3">
                  <div className="w-10 h-10 rounded-full bg-[#4D6BFE]/15 border border-[#4D6BFE]/40 text-[#7C91FF] font-display font-bold text-sm flex items-center justify-center">
                    {i + 1}
                  </div>
                  <step.icon className="w-5 h-5 text-[#4D6BFE]" />
                </div>
                <h3 className="font-display text-sm font-bold text-[#FFFFFF] mb-1.5">{step.title}</h3>
                <p className="text-xs text-[#A1A1AA] leading-relaxed">{step.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Section 06 – Our Portals */}
      <section id="portals" className="scroll-mt-24 py-20 md:py-24 px-4 md:px-8 border-b border-[#383838]/60">
        <div className="max-w-6xl mx-auto">
          <div className="text-center max-w-2xl mx-auto mb-14" data-aos="fade-up">
            <div className="text-xs font-semibold uppercase tracking-widest text-[#7C91FF] mb-3">
              Our Portals
            </div>
            <h2 className="font-display text-3xl md:text-4xl font-bold tracking-tight text-[#FFFFFF]">
              One Platform. Connected Stakeholders.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {portals.map((p, i) => (
              <Link
                key={p.to}
                to={p.to}
                data-aos="fade-up"
                data-aos-delay={i * 80}
                className="group rounded-2xl border border-[#383838] bg-[#26282B] p-7 hover:border-[#4D6BFE] transition-colors flex flex-col justify-between"
              >
                <div>
                  <div className="w-12 h-12 rounded-xl bg-[#4D6BFE]/15 border border-[#4D6BFE]/30 flex items-center justify-center mb-5">
                    <p.icon className="w-6 h-6 text-[#4D6BFE]" />
                  </div>
                  <h3 className="font-display text-xl font-bold text-[#FFFFFF] mb-2">{p.title}</h3>
                  <p className="text-sm text-[#A1A1AA] leading-relaxed mb-6">{p.desc}</p>
                </div>
                <div className="inline-flex items-center gap-2 text-sm font-semibold text-[#7C91FF] group-hover:text-[#FFFFFF] transition-colors">
                  Enter Portal
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Section 07 – Verify Medicine */}
      <section id="verify" className="scroll-mt-24 py-20 md:py-24 px-4 md:px-8 bg-[#202123] border-b border-[#383838]/60">
        <div className="max-w-2xl mx-auto" data-aos="fade-up">
          <div className="rounded-2xl border border-[#383838] bg-[#26282B] p-6 sm:p-8 shadow-xl">
            <div className="text-center mb-8">
              <h2 className="font-display text-2xl md:text-3xl font-bold text-[#FFFFFF] mb-2">
                Your Medicine. Your Confidence.
              </h2>
              <p className="text-sm text-[#A1A1AA]">
                Verify available medicine batch information using your digital receipt QR code or Batch ID.
              </p>
            </div>

            <div className="space-y-5">
              <div
                onClick={() => fileInputRef.current?.click()}
                className="flex flex-col items-center justify-center p-8 rounded-xl border border-dashed border-[#4D6BFE]/50 bg-[#171717] hover:bg-[#171717]/80 hover:border-[#4D6BFE] cursor-pointer transition-colors"
              >
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileUpload}
                  accept="image/*"
                  className="hidden"
                />
                <div className="w-12 h-12 rounded-full bg-[#4D6BFE]/15 flex items-center justify-center mb-3">
                  <Upload className="w-6 h-6 text-[#4D6BFE]" />
                </div>
                <div className="font-semibold text-sm text-[#FFFFFF]">
                  {isScanning ? "Scanning image..." : "Upload Bill QR Code"}
                </div>
                <div className="text-xs text-[#A1A1AA] mt-1">Supports PNG, JPG, WebP</div>
              </div>

              <div className="flex items-center gap-4">
                <div className="h-px flex-1 bg-[#383838]" />
                <span className="text-xs font-medium uppercase tracking-wider text-[#A1A1AA]">
                  Or enter Batch ID
                </span>
                <div className="h-px flex-1 bg-[#383838]" />
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#A1A1AA]" />
                  <input
                    value={manualBatchId}
                    onChange={(e) => setManualBatchId(e.target.value)}
                    placeholder="e.g. BATCH_1796477251_1"
                    className="w-full pl-10 pr-4 py-3 rounded-xl bg-[#171717] border border-[#383838] text-sm font-mono text-[#FFFFFF] placeholder:text-[#A1A1AA]/60 focus:outline-none focus:border-[#4D6BFE]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => manualBatchId && navigate(`/verify/${manualBatchId}`)}
                  className="px-6 py-3 rounded-xl bg-[#4D6BFE] text-[#FFFFFF] font-semibold hover:bg-[#7C91FF] transition-colors shrink-0"
                >
                  Verify
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 08 – Footer */}
      <footer className="bg-[#171717] py-8 px-4 md:px-8">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-start md:items-center justify-between gap-4 md:gap-12">
          <div className="flex items-center gap-2.5 shrink-0">
            <img src="/only_logo.png" alt="MediChain Logo" className="w-7 h-7 object-contain" />
            <span className="font-display font-bold text-base text-[#FFFFFF]">MediChain Technologies</span>
          </div>

          <p className="text-xs text-[#A1A1AA] leading-relaxed md:text-right max-w-md">
              © 2026 MediChain Technologies. All rights reserved.          
          </p>
        </div>
      </footer>
    </div>
  );
}
