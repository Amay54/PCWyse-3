import React from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/Button';

export const Forbidden: React.FC = () => {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 text-center">
      <h1 className="text-9xl font-extrabold text-primary tracking-widest">403</h1>
      <div className="bg-danger text-white px-2 text-sm rounded rotate-12 absolute mb-16 select-none">
        Access Forbidden
      </div>
      <h2 className="text-2xl font-bold mt-4 text-slate-800">
        You do not have permission to access this page.
      </h2>
      <p className="mt-2 text-neutral max-w-md">
        If you believe this is an error, please verify that you are logged into the correct account or contact support.
      </p>
      <Link to="/" replace className="mt-6">
        <Button>Back to Home</Button>
      </Link>
    </div>
  );
};

export default Forbidden;
