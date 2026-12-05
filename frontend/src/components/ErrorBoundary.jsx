import { Component } from "react";

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      message: error?.message || "An unexpected UI error occurred."
    };
  }

  componentDidCatch(error, info) {
    console.error("ErrorBoundary caught:", error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          className="panel"
          role="alert"
          style={{
            maxWidth: "560px",
            margin: "2rem auto",
            padding: "1.5rem",
            border: "1px solid #fecaca",
            background: "#fef2f2",
            borderRadius: "12px"
          }}
        >
          <h2 style={{ margin: "0 0 8px 0", color: "#991b1b", fontSize: "18px" }}>
            {this.props.title || "Something went wrong"}
          </h2>
          <p style={{ margin: "0 0 14px 0", color: "#7f1d1d", fontSize: "14px" }}>
            {this.state.message}
          </p>
          <button
            type="button"
            className="primary-button"
            onClick={() => this.setState({ hasError: false, message: "" })}
          >
            Try again
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
