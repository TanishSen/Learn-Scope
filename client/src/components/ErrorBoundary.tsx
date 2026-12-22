import { Component, type ReactNode } from "react";

/** Shows a way out instead of an empty page when something breaks while drawing it. */
export default class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main role="alert" className="flex min-h-screen flex-col items-center justify-center p-6 text-center">
        <h1 className="text-2xl font-bold text-gray-900">Something went wrong</h1>
        <p className="mt-2 text-gray-600">Your questions and answers are safe.</p>
        <a href="/" className="mt-6 font-medium text-green-700 underline">
          Reload LearnScope
        </a>
      </main>
    );
  }
}
