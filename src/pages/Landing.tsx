import React from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/Button';

export const Landing: React.FC = () => {
  const { isAuthenticated, role } = useAuth();

  const supportedDevices = [
    { name: 'Laptops', icon: '💻' },
    { name: 'Desktops', icon: '🖥️' },
    { name: 'Gaming PCs', icon: '🎮' },
    { name: 'Mobiles', icon: '📱' },
    { name: 'Tablets', icon: '📱' },
    { name: 'Printers', icon: '🖨️' },
    { name: 'Routers', icon: '🌐' },
    { name: 'Cameras', icon: '📷' },
    { name: 'Consoles', icon: '🕹️' },
    { name: 'Televisions', icon: '📺' },
    { name: 'Appliances', icon: '❄️' },
  ];

  const serviceFeatures = [
    {
      title: 'Doorstep Repairs',
      desc: 'Expert technicians arrive at your location or handle doorstep device collection.',
      icon: '🛠️',
    },
    {
      title: 'Preventive Maintenance',
      desc: 'Deep thermal repasting, dust cleaning, hardware health checks, and OS tuning.',
      icon: '🧹',
    },
    {
      title: 'Precision Diagnostics',
      desc: 'Transparent fault diagnosis with upfront pricing and zero hidden fees.',
      icon: '🔬',
    },
    {
      title: 'OTP-Secured Logistics',
      desc: '4-leg custody chain with 4-digit OTP verification for total device safety.',
      icon: '🔐',
    },
  ];

  const pricingTiers = [
    {
      name: 'Standard Care',
      price: '₹499 base fee',
      description: 'Standard diagnostic, doorstep pickup, and repair handling.',
      sla: 'SLA Response: 24 - 48 Hours',
    },
    {
      name: 'Express Care',
      price: '₹499 base + ₹499 Express',
      description: 'Expedited processing, priority technician dispatch, and fast-track delivery.',
      sla: 'SLA Response: 4 - 6 Hours',
    },
    {
      name: 'Emergency Care',
      price: '₹499 base + ₹999 Emergency',
      description: 'Immediate priority assignment with instant courier routing.',
      sla: 'SLA Response: 1 - 2 Hours',
    },
  ];

  const faqs = [
    {
      question: 'How do I book a repair or maintenance service?',
      answer: 'Sign in to PCWyse, select your device type (Laptop, Mobile, Desktop, Appliance, etc.), describe your issue, select your preferred pickup or onsite slot, and submit your request. Our verified partner handles the rest.',
    },
    {
      question: 'Is my data and physical device secure?',
      answer: 'Absolute device safety is guaranteed. Handover transits are guarded by 4-digit OTP handshakes between customer, courier, and technician. Every action is logged on our tamper-proof audit trail.',
    },
    {
      question: 'How are service charges calculated?',
      answer: 'We charge a transparent ₹499 base fee for doorstep pickup and professional diagnosis. If hardware replacement or component repair is needed, you receive an itemized quote for authorization before work begins.',
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
      {/* Header / Navbar */}
      <nav className="sticky top-0 z-50 border-b bg-white/95 backdrop-blur px-6 py-4 shadow-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <div className="flex items-center space-x-3">
            <span className="text-2xl font-black tracking-tight text-indigo-600">
              PCWyse
            </span>
            <span className="hidden sm:inline-block text-[10px] font-extrabold uppercase tracking-widest text-slate-400 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
              Smart Service. Simplified.
            </span>
          </div>
          <div className="flex items-center space-x-3">
            {isAuthenticated ? (
              <Link to={role === 'admin' ? '/admin' : role === 'technician' ? '/technician' : role === 'delivery_partner' ? '/delivery' : '/customer'}>
                <Button size="sm" className="bg-indigo-600 hover:bg-indigo-700">Go to Dashboard</Button>
              </Link>
            ) : (
              <>
                <Link to="/login">
                  <Button variant="ghost" size="sm">Sign In</Button>
                </Link>
                <Link to="/signup">
                  <Button size="sm" className="bg-indigo-600 hover:bg-indigo-700">Get Started</Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="bg-gradient-to-b from-white via-indigo-50/20 to-slate-50 px-6 py-20 text-center border-b">
        <div className="mx-auto max-w-4xl space-y-6">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-indigo-100/80 border border-indigo-200 text-indigo-800 text-xs font-extrabold tracking-wide uppercase">
            ⚡ India's Smart Service Marketplace
          </div>
          <h1 className="text-4xl font-extrabold tracking-tight text-slate-900 sm:text-6xl leading-tight">
            India's Most Trusted Device Repair & Home Service Platform
          </h1>
          <p className="text-base sm:text-lg leading-relaxed text-slate-600 max-w-2xl mx-auto font-normal">
            Book trusted doorstep services, track every request in real time, and connect with verified professionals for repairs, maintenance, and asset care — all from one platform.
          </p>
          <div className="pt-4 flex flex-wrap items-center justify-center gap-4">
            {isAuthenticated ? (
              role === 'customer' ? (
                <Link to="/customer/book">
                  <Button size="lg" className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-8 shadow-lg shadow-indigo-600/20">
                    Book a Service
                  </Button>
                </Link>
              ) : (
                <Link to={role === 'admin' ? '/admin/dashboard' : role === 'technician' ? '/technician/dashboard' : role === 'delivery_partner' ? '/delivery/dashboard' : '/customer/dashboard'}>
                  <Button size="lg" className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-8 shadow-lg shadow-indigo-600/20">
                    Go to Dashboard
                  </Button>
                </Link>
              )
            ) : (
              <Link to="/signup">
                <Button size="lg" className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-8 shadow-lg shadow-indigo-600/20">
                  Book a Service
                </Button>
              </Link>
            )}
            <a href="#vision" className="text-sm font-bold text-slate-700 hover:text-indigo-600 transition flex items-center gap-1">
              Our Vision & Mission <span>→</span>
            </a>
          </div>
        </div>
      </section>

      {/* Multi-Device Supported Strip */}
      <section className="bg-white px-6 py-10 border-b">
        <div className="mx-auto max-w-7xl text-center">
          <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-6">
            Supported Device Categories & Services
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            {supportedDevices.map((dev) => (
              <span key={dev.name} className="flex items-center gap-2 px-4 py-2 rounded-xl border bg-slate-50 text-xs font-bold text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/50 transition">
                <span>{dev.icon}</span>
                <span>{dev.name}</span>
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Vision & Mission Section */}
      <section id="vision" className="px-6 py-16 mx-auto max-w-7xl">
        <div className="text-center max-w-2xl mx-auto space-y-2 mb-12">
          <h2 className="text-3xl font-extrabold tracking-tight text-slate-900">
            Driven by Purpose & Technology
          </h2>
          <p className="text-sm text-slate-500">
            Building the infrastructure for India's doorstep service economy.
          </p>
        </div>

        <div className="grid gap-8 md:grid-cols-2">
          <div className="rounded-2xl border bg-gradient-to-br from-indigo-900 to-slate-900 p-8 text-white shadow-xl space-y-4">
            <div className="w-12 h-12 rounded-xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-2xl">
              👁️
            </div>
            <h3 className="text-xl font-bold tracking-tight text-white">Our Vision</h3>
            <p className="text-sm leading-relaxed text-indigo-100/90 font-normal">
              "To become India's most trusted service-commerce platform for repair, maintenance, and asset care by delivering fast, transparent, and technology-driven doorstep services."
            </p>
          </div>

          <div className="rounded-2xl border bg-white p-8 text-slate-800 shadow-sm space-y-4">
            <div className="w-12 h-12 rounded-xl bg-emerald-100 border border-emerald-200 flex items-center justify-center text-2xl">
              🎯
            </div>
            <h3 className="text-xl font-bold tracking-tight text-slate-900">Our Mission</h3>
            <p className="text-sm leading-relaxed text-slate-600 font-normal">
              "Making repair and maintenance as easy as ordering food or groceries online."
            </p>
          </div>
        </div>
      </section>

      {/* Platform Features / Services */}
      <section className="bg-white px-6 py-16 border-y">
        <div className="mx-auto max-w-7xl">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <h2 className="text-3xl font-extrabold tracking-tight text-slate-900">
              Why Customers Choose PCWyse
            </h2>
            <p className="text-sm text-slate-500 mt-2">
              End-to-end device protection, transparent workflow, and verified professionals.
            </p>
          </div>

          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {serviceFeatures.map((feat) => (
              <div key={feat.title} className="rounded-xl border bg-slate-50/50 p-6 space-y-3 hover:bg-white hover:shadow-md transition">
                <div className="text-3xl">{feat.icon}</div>
                <h3 className="text-base font-bold text-slate-800">{feat.title}</h3>
                <p className="text-xs text-slate-600 leading-relaxed">{feat.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing Tiers */}
      <section className="px-6 py-16 mx-auto max-w-7xl">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <h2 className="text-3xl font-extrabold tracking-tight text-slate-900">
            Transparent Service Tiers
          </h2>
          <p className="text-sm text-slate-500 mt-2">
            Choose standard, express, or emergency service response times.
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          {pricingTiers.map((tier) => (
            <div key={tier.name} className="flex flex-col justify-between rounded-2xl border bg-white p-6 shadow-sm hover:border-indigo-300 transition space-y-6">
              <div className="space-y-3">
                <h3 className="text-lg font-bold text-slate-800">{tier.name}</h3>
                <p className="text-2xl font-black text-indigo-600">{tier.price}</p>
                <p className="text-xs text-slate-600 leading-relaxed">{tier.description}</p>
              </div>
              <div className="border-t pt-4 text-xs font-bold text-indigo-700 bg-indigo-50/50 p-3 rounded-xl border border-indigo-100">
                {tier.sla}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* FAQs */}
      <section className="bg-white px-6 py-16 border-t">
        <div className="mx-auto max-w-3xl space-y-8">
          <h2 className="text-3xl font-extrabold text-center tracking-tight text-slate-900">
            Frequently Asked Questions
          </h2>
          <div className="divide-y divide-slate-200">
            {faqs.map((faq) => (
              <div key={faq.question} className="py-5 space-y-2">
                <h3 className="text-base font-bold text-slate-800">{faq.question}</h3>
                <p className="text-xs text-slate-600 leading-relaxed">{faq.answer}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-slate-950 text-slate-400 px-6 py-12 border-t mt-auto">
        <div className="mx-auto max-w-7xl flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="space-y-1 text-center md:text-left">
            <span className="text-xl font-black text-white">PCWyse</span>
            <p className="text-xs text-slate-400">Smart Service. Simplified.</p>
          </div>
          <p className="text-xs text-slate-500 text-center">
            &copy; {new Date().getFullYear()} PCWyse Technology. All rights reserved. India's Smart Service Marketplace.
          </p>
        </div>
      </footer>
    </div>
  );
};

export default Landing;
