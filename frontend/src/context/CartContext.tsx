'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { CartDto } from '@techa/shared';
import { useAuth } from './AuthContext';
import { commerceClient } from '../lib/commerce-client';

interface CartContextValue {
  cart: CartDto | null;
  itemCount: number;
  isLoading: boolean;
  pendingCourseId: string | null;
  refreshCart: () => Promise<CartDto | null>;
  addCourse: (courseId: string) => Promise<CartDto>;
  removeCourse: (courseId: string) => Promise<CartDto>;
  clearCart: () => Promise<CartDto>;
  isInCart: (courseId: string) => boolean;
}

const DEFAULT_CART_CONTEXT: CartContextValue = {
  cart: null,
  itemCount: 0,
  isLoading: false,
  pendingCourseId: null,
  refreshCart: async () => null,
  addCourse: async () => {
    throw new Error('CartProvider در دسترس نیست.');
  },
  removeCourse: async () => {
    throw new Error('CartProvider در دسترس نیست.');
  },
  clearCart: async () => {
    throw new Error('CartProvider در دسترس نیست.');
  },
  isInCart: () => false,
};

const CartContext = createContext<CartContextValue>(DEFAULT_CART_CONTEXT);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const [cart, setCart] = useState<CartDto | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [pendingCourseId, setPendingCourseId] = useState<string | null>(null);

  const refreshCart = useCallback(async (): Promise<CartDto | null> => {
    if (!isAuthenticated) {
      setCart(null);
      return null;
    }
    setIsLoading(true);
    try {
      const nextCart = await commerceClient.getCart();
      setCart(nextCart);
      return nextCart;
    } catch {
      return null;
    } finally {
      setIsLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (authLoading) return;
    if (!isAuthenticated) {
      setCart(null);
      setIsLoading(false);
      return;
    }
    let cancelled = false;
    setIsLoading(true);
    commerceClient
      .getCart()
      .then((data) => {
        if (!cancelled) setCart(data);
      })
      .catch(() => {
        if (!cancelled) setCart(null);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, authLoading]);

  const addCourse = useCallback(async (courseId: string): Promise<CartDto> => {
    setPendingCourseId(courseId);
    try {
      const nextCart = await commerceClient.addToCart(courseId);
      setCart(nextCart);
      return nextCart;
    } finally {
      setPendingCourseId(null);
    }
  }, []);

  const removeCourse = useCallback(async (courseId: string): Promise<CartDto> => {
    setPendingCourseId(courseId);
    try {
      const nextCart = await commerceClient.removeFromCart(courseId);
      setCart(nextCart);
      return nextCart;
    } finally {
      setPendingCourseId(null);
    }
  }, []);

  const clearCart = useCallback(async (): Promise<CartDto> => {
    setIsLoading(true);
    try {
      const nextCart = await commerceClient.clearCart();
      setCart(nextCart);
      return nextCart;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const itemIds = useMemo(() => {
    return new Set((cart?.items || []).map((item) => item.courseId));
  }, [cart?.items]);

  const isInCart = useCallback(
    (courseId: string) => {
      return itemIds.has(courseId);
    },
    [itemIds]
  );

  const value = useMemo<CartContextValue>(
    () => ({
      cart,
      itemCount: cart?.itemCount ?? 0,
      isLoading,
      pendingCourseId,
      refreshCart,
      addCourse,
      removeCourse,
      clearCart,
      isInCart,
    }),
    [cart, isLoading, pendingCourseId, refreshCart, addCourse, removeCourse, clearCart, isInCart]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  return useContext(CartContext);
}
