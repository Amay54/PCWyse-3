function e(e,t){let n=e.invoice_number||`INV-${e.id?e.id.slice(0,8).toUpperCase():`2026-001`}`,r=new Date(e.updated_at||e.created_at||Date.now()).toLocaleDateString(`en-IN`,{day:`numeric`,month:`short`,year:`numeric`}),i=t?.amount?t.amount/1.18:e.estimated_price||3500,a=i*.18,o=i+a;return`
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>PCWyse Tax Invoice - ${n}</title>
  <style>
    body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; margin: 0; padding: 30px; color: #1e293b; background: #fff; }
    .invoice-card { max-width: 800px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; padding: 40px; box-shadow: 0 10px 25px rgba(0,0,0,0.05); }
    .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #6366f1; padding-bottom: 20px; margin-bottom: 30px; }
    .brand { font-size: 28px; font-weight: 900; color: #4f46e5; letter-spacing: -0.5px; }
    .brand span { color: #06b6d4; }
    .invoice-title { font-size: 20px; font-weight: 800; color: #0f172a; text-transform: uppercase; text-align: right; }
    .meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-bottom: 30px; }
    .box { background: #f8fafc; padding: 15px; border-radius: 8px; border: 1px solid #f1f5f9; font-size: 13px; }
    .box-title { font-size: 11px; font-weight: 800; text-transform: uppercase; color: #64748b; margin-bottom: 6px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 30px; }
    th { background: #f1f5f9; text-align: left; padding: 12px; font-size: 11px; text-transform: uppercase; color: #475569; }
    td { padding: 14px 12px; border-bottom: 1px solid #e2e8f0; font-size: 13px; }
    .total-section { margin-left: auto; width: 280px; }
    .row { display: flex; justify-content: space-between; padding: 8px 0; font-size: 13px; }
    .row.grand { font-size: 16px; font-weight: 800; color: #4f46e5; border-top: 2px solid #e2e8f0; padding-top: 12px; }
    .footer { text-align: center; margin-top: 40px; font-size: 11px; color: #94a3b8; border-top: 1px solid #f1f5f9; padding-top: 20px; }
    @media print { body { padding: 0; } .invoice-card { border: none; shadow: none; } }
  </style>
</head>
<body>
  <div class="invoice-card">
    <div class="header">
      <div>
        <div class="brand">PC<span>Wyse</span></div>
        <p style="margin: 4px 0 0 0; font-size: 12px; color: #64748b;">Enterprise On-Demand Device Repair & Logistics</p>
      </div>
      <div>
        <div class="invoice-title">Tax Invoice</div>
        <p style="margin: 4px 0 0 0; font-size: 12px; color: #64748b; font-family: monospace;">${n}</p>
        <p style="margin: 2px 0 0 0; font-size: 11px; color: #94a3b8;">Date: ${r}</p>
      </div>
    </div>

    <div class="meta-grid">
      <div class="box">
        <div class="box-title">Billed To Customer</div>
        <p style="margin: 0; font-weight: 700;">${e.customer?.full_name||`Customer`}</p>
        <p style="margin: 2px 0 0 0; color: #64748b;">Phone: ${e.customer?.phone_number||`N/A`}</p>
        <p style="margin: 2px 0 0 0; color: #64748b;">Address: ${e.pickup_address?.street_address||`Customer Delivery Address`}</p>
      </div>
      <div class="box">
        <div class="box-title">Service Partner & Payment Details</div>
        <p style="margin: 0; font-weight: 700;">Technician: ${e.technician?.shop_name||`PCWyse Service Center`}</p>
        <p style="margin: 2px 0 0 0; color: #64748b;">Razorpay Order: ${t?.razorpay_order_id||`order_ref_verified`}</p>
        <p style="margin: 2px 0 0 0; color: #10b981; font-weight: 700;">Payment Status: PAID ✓</p>
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th>Item & Service Description</th>
          <th>Device Category</th>
          <th>Qty</th>
          <th style="text-align: right;">Amount (₹)</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>
            <strong>${e.brand||`Laptop`} ${e.model||`Repair`}</strong><br/>
            <span style="font-size: 11px; color: #64748b;">Issue: ${e.problem_description||`Hardware Repair & Servicing`}</span>
          </td>
          <td>${e.problem_category||`Hardware`}</td>
          <td>1</td>
          <td style="text-align: right; font-weight: 700;">₹${i.toFixed(2)}</td>
        </tr>
      </tbody>
    </table>

    <div class="total-section">
      <div class="row">
        <span>Subtotal</span>
        <span>₹${i.toFixed(2)}</span>
      </div>
      <div class="row">
        <span>GST (18%)</span>
        <span>₹${a.toFixed(2)}</span>
      </div>
      <div class="row grand">
        <span>Total Paid</span>
        <span>₹${o.toFixed(2)}</span>
      </div>
    </div>

    <div class="footer">
      <p style="margin: 0;">Thank you for choosing PCWyse! For support, email support@pcwyse.com or call +91 98765 43210.</p>
      <p style="margin: 4px 0 0 0;">This is a computer-generated tax invoice. No signature required.</p>
    </div>
  </div>
</body>
</html>
  `}function t(t,n){let r=e(t,n),i=window.open(``,`_blank`);i&&(i.document.write(r),i.document.close(),setTimeout(()=>{i.print()},500))}export{t};