import type { Metadata } from "next";
import "./styles.css";
export const metadata: Metadata={title:"WHENCE Loan Management System",description:"Single-owner loan management"};
export default function Layout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>}
