import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link, useNavigate } from 'react-router-dom';
import { authService } from '@/services/api/auth';
import { useAuth } from '@/hooks/useAuth';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Button } from '@/components/ui/Button';

const signupSchema = z
  .object({
    fullName: z.string().min(2, 'Name must be at least 2 characters long'),
    email: z.string().email('Please enter a valid email address'),
    phoneNumber: z
      .string()
      .regex(/^[6-9]\d{9}$/, 'Please enter a valid 10-digit Indian phone number starting with 6-9'),
    role: z.enum(['customer', 'technician', 'delivery_partner']),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters long')
      .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
      .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
      .regex(/\d/, 'Password must contain at least one number'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords don't match",
    path: ['confirmPassword'],
  });

type SignupFormValues = z.infer<typeof signupSchema>;

export const Signup: React.FC = () => {
  const navigate = useNavigate();
  const { isAuthenticated, role, loading: authLoading } = useAuth();

  React.useEffect(() => {
    if (!authLoading && isAuthenticated && role) {
      const dest = role === 'admin' ? '/admin' : role === 'technician' ? '/technician' : role === 'delivery_partner' ? '/delivery' : '/customer';
      navigate(dest, { replace: true });
    }
  }, [isAuthenticated, role, authLoading, navigate]);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<SignupFormValues>({
    resolver: zodResolver(signupSchema),
    defaultValues: {
      role: 'customer',
    },
  });

  const onSubmit = async (values: SignupFormValues) => {
    setLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await authService.signUp(
        values.email,
        values.password,
        values.fullName,
        values.phoneNumber,
        values.role
      );
      setSuccessMsg(
        'Registration successful! Please check your email inbox to verify your account before logging in.'
      );
    } catch (err) {
      console.error(err);
      setErrorMsg((err as Error).message || 'An error occurred during registration. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const roleOptions = [
    { value: 'customer', label: 'Customer (Laptop Owner)' },
    { value: 'technician', label: 'Technician (Freelancer/Shop)' },
    { value: 'delivery_partner', label: 'Delivery Partner (Logistics)' },
  ];

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12 sm:px-6 lg:px-8">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-1">
          <CardTitle className="text-center text-3xl font-bold tracking-tight text-primary">
            PCWyse
          </CardTitle>
          <p className="text-center text-xs font-bold text-indigo-600 uppercase tracking-widest">
            Smart Service. Simplified.
          </p>
          <CardDescription className="text-center pt-1">
            Create your new account
          </CardDescription>
        </CardHeader>
        <CardContent>
          {successMsg ? (
            <div className="rounded-md bg-success-light p-4 text-center text-sm text-success font-semibold space-y-4">
              <p>{successMsg}</p>
              <Link to="/login" className="block">
                <Button className="w-full">Proceed to Login</Button>
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-3">
              {errorMsg && (
                <div className="rounded-md bg-danger-light p-3 text-sm text-danger font-medium">
                  {errorMsg}
                </div>
              )}

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Full Name</label>
                <Input
                  placeholder="John Doe"
                  error={errors.fullName?.message}
                  {...register('fullName')}
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Email Address</label>
                <Input
                  type="email"
                  placeholder="name@example.com"
                  error={errors.email?.message}
                  {...register('email')}
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Phone Number</label>
                <Input
                  placeholder="9876543210"
                  error={errors.phoneNumber?.message}
                  {...register('phoneNumber')}
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">I want to register as</label>
                <Select
                  options={roleOptions}
                  error={errors.role?.message}
                  {...register('role')}
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Password</label>
                <Input
                  type="password"
                  placeholder="••••••••"
                  error={errors.password?.message}
                  {...register('password')}
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Confirm Password</label>
                <Input
                  type="password"
                  placeholder="••••••••"
                  error={errors.confirmPassword?.message}
                  {...register('confirmPassword')}
                />
              </div>

              <Button type="submit" className="w-full mt-3" loading={loading}>
                Register Account
              </Button>
            </form>
          )}
        </CardContent>
        {!successMsg && (
          <CardFooter className="justify-center">
            <p className="text-xs text-slate-600">
              Already have an account?{' '}
              <Link to="/login" className="font-semibold text-primary hover:underline">
                Sign In
              </Link>
            </p>
          </CardFooter>
        )}
      </Card>
    </div>
  );
};

export default Signup;
