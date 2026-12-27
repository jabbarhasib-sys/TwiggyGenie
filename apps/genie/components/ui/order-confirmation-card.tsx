"use client";

import * as React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { CheckCircle2 } from "lucide-react";

interface OrderConfirmationCardProps {
  orderId: string;
  paymentMethod: string;
  dateTime: string;
  totalAmount: string;
  onGoToAccount: () => void;
  title?: string;
  buttonText?: string;
  icon?: React.ReactNode;
  className?: string;
}

export const OrderConfirmationCard: React.FC<OrderConfirmationCardProps> = ({
  orderId,
  paymentMethod,
  dateTime,
  totalAmount,
  onGoToAccount,
  title = "Your order has been successfully submitted",
  buttonText = "Track Live Order",
  icon = <CheckCircle2 className="h-12 w-12 text-emerald-400" />,
  className = "",
}) => {
  const details = [
    { label: "Order ID", value: orderId },
    { label: "Payment Method", value: paymentMethod },
    { label: "Date & Time", value: dateTime },
    { label: "Total", value: totalAmount, isBold: true },
  ];

  const containerVariants = {
    hidden: { opacity: 0, scale: 0.95 },
    visible: {
      opacity: 1,
      scale: 1,
      transition: { duration: 0.4, ease: "easeInOut" as const, staggerChildren: 0.08 },
    },
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 16 },
    visible: { opacity: 1, y: 0, transition: { type: "spring" as const, stiffness: 120 } },
  };

  return (
    <AnimatePresence>
      <motion.div
        variants={containerVariants}
        initial="hidden"
        animate="visible"
        aria-live="polite"
        className={`w-full max-w-sm rounded-2xl border border-slate-700 bg-slate-900/95 text-slate-100 shadow-2xl p-6 sm:p-8 ${className}`}
      >
        <div className="flex flex-col items-center space-y-5 text-center">
          <motion.div variants={itemVariants}>{icon}</motion.div>
          <motion.h2 variants={itemVariants} className="text-xl font-semibold">
            {title}
          </motion.h2>
          <motion.div variants={itemVariants} className="w-full space-y-3 pt-2">
            {details.map((item, index) => (
              <div
                key={item.label}
                className={`flex items-center justify-between text-sm ${
                  index === details.length - 1
                    ? "pt-1 font-bold text-white"
                    : "border-b border-slate-800 pb-3 text-slate-400"
                }`}
              >
                <span>{item.label}</span>
                <span className={item.isBold ? "text-lg text-emerald-400 font-mono" : "font-mono text-slate-200"}>
                  {item.value}
                </span>
              </div>
            ))}
          </motion.div>
          <motion.div variants={itemVariants} className="w-full pt-2">
            <button
              type="button"
              onClick={onGoToAccount}
              className="w-full h-11 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm transition-all"
            >
              {buttonText}
            </button>
          </motion.div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
};
