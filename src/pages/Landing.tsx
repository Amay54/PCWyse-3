import React from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/Button';

export const Landing: React.FC = () => {
  const { isAuthenticated, role } = useAuth();

  const supportedBrands = [
    'Dell', 'HP', 'Lenovo', 'ASUS', 'Acer', 'Apple', 'MSI', 'Samsung', 'Microsoft', 'LG'
  ];

  const pricingTiers = [
    {
      name: 'Normal Service',
      price: '₹499 base fee',
      description: 'Standard diagnostic and repair pickup.',
      sla: 'SLA response: 24 - 48 Hours',
    },
    {
      name: 'Express Service',
      price: '₹499 base + ₹499 Express fee',
      description: 'Expedited processing and prioritization.',
      sla: 'SLA response: 4 - 6 Hours',
    },
    {
      name: 'Emergency Service',
      price: '₹499 base + ₹999 Emergency fee',
      description: 'Immediate technician assignment.',
      sla: 'SLA response: 1 - 2 Hours',
    },
  ];

  const faqs = [
    {
      question: 'How do I book a laptop repair?',
      answer: 'Create an account, select your laptop brand, fill in details of the issues, choose your preferred pickup slot, select your priority level, and submit the payment. Our delivery partner will collect it from your doorstep.',
    },
    {
      question: 'Is my laptop data secure?',
      answer: 'Yes, data confidentiality is our priority. Technicians are verified professionals, and all repair status actions and handovers are fully audited and logged on our platform.',
    },
    {
      question: 'Are there diagnostic charges?',
      answer: 'The base diagnostic and pickup fee is ₹499. If the technician identifies additional repairs/parts, a revised quotation is sent for your authorization before work begins.',
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Header / Navbar */}
      <nav className="sticky top-0 z-50 border-b bg-white/95 px-6 py-4 shadow-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <span className="text-2xl font-bold tracking-tight text-primary">
            PCWyse
          </span>
          <div className="flex items-center space-x-4">
            {isAuthenticated ? (
              <Link to={role === 'admin' ? '/admin' : role === 'technician' ? '/technician' : role === 'delivery_partner' ? '/delivery' : '/customer'}>
                <Button size="sm">Go to Dashboard</Button>
              </Link>
            ) : (
              <>
                <Link to="/login">
                  <Button variant="ghost" size="sm">Sign In</Button>
                </Link>
                <Link to="/signup">
                  <Button size="sm">Get Started</Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="bg-white px-6 py-20 text-center border-b">
        <div className="mx-auto max-w-4xl">
          <h1 className="text-4xl font-extrabold tracking-tight text-slate-900 sm:text-6xl">
            India's Most Reliable Laptop Repair Marketplace
          </h1>
          <p className="mt-6 text-lg leading-8 text-neutral max-w-2xl mx-auto">
            Book professional diagnostics, track repairs in real time, and coordinate pickups and deliveries with full transparency and zero hassle.
          </p>
          <div className="mt-10 flex items-center justify-center gap-x-6">
            <Link to="/signup">
              <Button size="lg">Book a Repair</Button>
            </Link>
            <a href="#services" className="text-sm font-semibold leading-6 text-slate-900 hover:underline">
              How it works <span aria-hidden="true">→</span>
            </a>
          </div>
        </div>
      </section>

      {/* Services/How it works */}
      <section id="services" className="px-6 py-16 mx-auto max-w-7xl">
        <h2 className="text-3xl font-bold text-center tracking-tight text-slate-900">
          How PCWyse Works
        </h2>
        <div className="mt-12 grid gap-8 sm:grid-cols-3">
          <div className="rounded-lg border bg-white p-6 shadow-sm">
            <div className="flex h-12 w-12 items-center justify-center rounded-md bg-primary text-white font-bold text-lg mb-4">
              1
            </div>
            <h3 className="text-lg font-bold text-slate-800">Request Pickup</h3>
            <p className="mt-2 text-sm text-neutral">
              Submit your request using our step-by-step wizard. Choose custom pickup times and select normal, express, or emergency priorities.
            </p>
          </div>
          <div className="rounded-lg border bg-white p-6 shadow-sm">
            <div className="flex h-12 w-12 items-center justify-center rounded-md bg-primary text-white font-bold text-lg mb-4">
              2
            </div>
            <h3 className="text-lg font-bold text-slate-800">Expert Diagnosis</h3>
            <p className="mt-2 text-sm text-neutral">
              Laptops are routed to verified technicians. Get detailed quotes and live progress updates direct from the workbench.
            </p>
          </div>
          <div className="rounded-lg border bg-white p-6 shadow-sm">
            <div className="flex h-12 w-12 items-center justify-center rounded-md bg-primary text-white font-bold text-lg mb-4">
              3
            </div>
            <h3 className="text-lg font-bold text-slate-800">Secure Delivery</h3>
            <p className="mt-2 text-sm text-neutral">
              Laptops are returned to your address using OTP handshakes, with all transits logged in real-time.
            </p>
          </div>
        </div>
      </section>

      {/* Supported Brands */}
      <section className="bg-white px-6 py-12 border-y">
        <div className="mx-auto max-w-7xl text-center">
          <h2 className="text-lg font-semibold text-primary">Supported Brands</h2>
          <div className="mt-6 flex flex-wrap justify-center gap-6">
            {supportedBrands.map((brand) => (
              <span key={brand} className="px-4 py-2 rounded-full border bg-slate-50 text-sm font-semibold text-slate-700">
                {brand}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing Information */}
      <section className="px-6 py-16 mx-auto max-w-7xl">
        <h2 className="text-3xl font-bold text-center tracking-tight text-slate-900">
          Transparent Service Tiers
        </h2>
        <div className="mt-12 grid gap-8 sm:grid-cols-3">
          {pricingTiers.map((tier) => (
            <div key={tier.name} className="flex flex-col justify-between rounded-lg border bg-white p-6 shadow-sm">
              <div>
                <h3 className="text-lg font-bold text-slate-800">{tier.name}</h3>
                <p className="mt-4 text-2xl font-extrabold text-primary">{tier.price}</p>
                <p className="mt-2 text-sm text-neutral">{tier.description}</p>
              </div>
              <div className="mt-6 border-t pt-4 text-xs font-semibold text-primary">
                {tier.sla}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* FAQs */}
      <section className="bg-white px-6 py-16 border-t">
        <div className="mx-auto max-w-3xl">
          <h2 className="text-3xl font-bold text-center tracking-tight text-slate-900 mb-12">
            Frequently Asked Questions
          </h2>
          <div className="space-y-8">
            {faqs.map((faq) => (
              <div key={faq.question} className="space-y-2">
                <h3 className="text-lg font-bold text-slate-800">{faq.question}</h3>
                <p className="text-sm text-neutral">{faq.answer}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-slate-950 text-slate-400 px-6 py-12 border-t mt-auto">
        <div className="mx-auto max-w-7xl flex flex-col sm:flex-row items-center justify-between gap-6">
          <span className="text-lg font-bold text-white">PCWyse</span>
          <p className="text-xs text-neutral-light/60">
            &copy; {new Date().getFullYear()} PCWyse Technology. All rights reserved. Internal Use Only.
          </p>
        </div>
      </footer>
    </div>
  );
};

export default Landing;
