
import React from "react";
import "./PublicHome.css";

function PublicHome({ onStartChat }) {
  return (
    <div className="public-home">
      <header className="public-header">
        <a className="public-brand" href="/">
          <span className="public-logo">T</span>
          <span>TRULEXITY</span>
        </a>

        <nav className="public-nav">
          <a href="#features">Features</a>
          <a href="/about">About</a>
          <a href="/contact">Contact</a>
          <button onClick={onStartChat}>Start Chatting</button>
        </nav>
      </header>

      <main>
        <section className="public-hero">
          <span className="public-eyebrow">
            INTELLIGENCE • INNOVATION • TRUST
          </span>

          <h1>
            Meet your AI assistant.
            <span> Built for everyday work.</span>
          </h1>

          <p>
            Trulexity is an AI-powered platform designed to help people
            explore ideas, understand information, and work with documents
            through a simple conversational experience.
          </p>

          <button
            className="public-primary"
            onClick={onStartChat}
          >
            Start Chatting
          </button>

          <p className="public-note">
            Explore AI assistance for learning, writing, and everyday tasks.
          </p>
        </section>

        <section id="features" className="public-features">
          <h2>Explore Trulexity</h2>
          <p className="public-section-intro">
            A convenient place to get help with information and digital tasks.
          </p>

          <div className="public-feature-grid">
            <article className="public-feature">
              <h3>AI Chat</h3>
              <p>
                Ask questions, explore ideas, and get assistance with
                everyday information needs.
              </p>
            </article>

            <article className="public-feature">
              <h3>Document Assistance</h3>
              <p>
                Work with supported documents to help understand their
                contents and find relevant information.
              </p>
            </article>

            <article className="public-feature">
              <h3>Writing and Learning</h3>
              <p>
                Get help organizing thoughts, drafting text, and learning
                about topics that interest you.
              </p>
            </article>
          </div>
        </section>

        <section className="public-about">
          <h2>Our mission</h2>
          <p>
            Trulexity aims to make AI assistance approachable and useful
            through an accessible, user-friendly experience. We focus on
            helping users explore information and complete everyday tasks.
          </p>
          <button
            className="public-secondary"
            onClick={onStartChat}
          >
            Explore the AI Assistant
          </button>
        </section>
      </main>

      <footer className="public-footer">
        <p>Trulexity Global AI Technologies</p>
        <p>Intelligence • Innovation • Trust</p>
        <div className="public-footer-links">
          <a href="/about">About</a>
          <a href="/contact">Contact</a>
          <a href="/privacy">Privacy Policy</a>
          <a href="/terms">Terms of Service</a>
        </div>
        <p>© {new Date().getFullYear()} Trulexity. All rights reserved.</p>
      </footer>
    </div>
  );
}
export default PublicHome;