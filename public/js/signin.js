(async function () {
  const form = document.getElementById("signin-form");
  const message = document.getElementById("signin-message");
  const button = form.querySelector("button");
  const setMessage = text => { message.textContent = text; };

  try {
    await window.AKAuth.ready;
    if (await window.AKAuth.getSession()) {
      window.location.replace("/");
      return;
    }
  } catch {
    setMessage("Sign-in is temporarily unavailable. Please contact your administrator.");
    return;
  }

  form.addEventListener("submit", async event => {
    event.preventDefault();
    button.disabled = true;
    setMessage("Sending sign-in link…");
    try {
      const { error } = await window.AKAuth.signInWithEmail(form.elements.email.value.trim());
      if (error) throw error;
      setMessage("If this address is invited, a sign-in link will arrive shortly.");
    } catch {
      setMessage("Could not send the sign-in link. Check the address or contact your administrator.");
    } finally {
      button.disabled = false;
    }
  });
})();
