'use client';

import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import InputField from '@/components/forms/InputField';
import FooterLink from '@/components/forms/FooterLink';
import {signInWithEmail} from "@/lib/actions/auth.action";
import {toast} from "sonner";
import {useRouter} from "next/navigation";
import {useEffect} from "react";

/** Messages for ?error= values that better-auth adds when a confirmation link fails. */
const VERIFY_ERRORS: Record<string, string> = {
    token_expired: 'That confirmation link has expired. Sign in to get a new one.',
    invalid_token: 'That confirmation link is not valid. Sign in to get a new one.',
    user_not_found: 'No account was found for that confirmation link. Please sign up again.',
};

const SignIn = () => {
    const router = useRouter()
    const {
        register,
        handleSubmit,
        formState: { errors, isSubmitting },
    } = useForm<SignInFormData>({
        defaultValues: {
            email: '',
            password: '',
        },
        mode: 'onBlur',
    });

    // Read once on load; window is used so the page needs no Suspense boundary for search params.
    useEffect(() => {
        const error = new URLSearchParams(window.location.search).get('error');
        if (error) {
            toast.error('Email not confirmed', { description: VERIFY_ERRORS[error] ?? 'The confirmation link did not work. Sign in to get a new one.' });
        }
    }, []);

    const onSubmit = async (data: SignInFormData) => {
        try {
            const result = await signInWithEmail(data);
            if (result.success) router.push('/');
            else toast.error('Sign in failed', { description: result.error });
        } catch (e) {
            console.error(e);
            toast.error('Sign in failed', {
                description: e instanceof Error ? e.message : 'Failed to sign in.'
            })
        }
    }

    return (
        <>
            <h1 className="form-title">Welcome back</h1>

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
                <InputField
                    name="email"
                    label="Email"
                    placeholder="example@mail.com"
                    register={register}
                    error={errors.email}
                    validation={{ required: 'Email is required', pattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/ }}
                />

                <InputField
                    name="password"
                    label="Password"
                    placeholder="Enter your password"
                    type="password"
                    register={register}
                    error={errors.password}
                    validation={{ required: 'Password is required', minLength: 8 }}
                />

                <Button type="submit" disabled={isSubmitting} className="yellow-btn w-full mt-5">
                    {isSubmitting ? 'Signing In' : 'Sign In'}
                </Button>

                <FooterLink text="Don't have an account?" linkText="Create an account" href="/sign-up" />
            </form>
        </>
    );
};
export default SignIn;