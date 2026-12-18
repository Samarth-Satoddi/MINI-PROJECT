import { useState } from "react";
import { SERVICE_CATEGORIES } from "../config/categories";
import { FeedbackToast } from "./FeedbackToast";

const emptyProvider = {
  name: "",
  category: "",
  location: "",
  hourlyRate: "",
  phone: "",
  email: "",
  services: "",
  description: "",
};

function getInitialFormData(editingProvider) {
  if (!editingProvider) return emptyProvider;
  return {
    name: editingProvider.name || "",
    category: editingProvider.category || "",
    location: editingProvider.location || "",
    hourlyRate: editingProvider.hourlyRate ?? "",
    phone: editingProvider.phone || "",
    email: editingProvider.email || "",
    services: Array.isArray(editingProvider.services) ? editingProvider.services.join(", ") : "",
    description: editingProvider.description || "",
  };
}

let slotKeyCounter = 0;
function makeSlotKey() {
  slotKeyCounter += 1;
  return `slot-${slotKeyCounter}`;
}

function getInitialAvailability(editingProvider) {
  if (Array.isArray(editingProvider?.availability) && editingProvider.availability.length > 0) {
    return editingProvider.availability.map(slot => ({
      _key: slot._id || makeSlotKey(),
      date: slot.date || "",
      startTime: slot.startTime || "",
      endTime: slot.endTime || "",
      isAvailable: slot.isAvailable !== undefined ? slot.isAvailable : true,
    }));
  }
  return [{ _key: makeSlotKey(), date: "", startTime: "", endTime: "" }];
}

function EventForm({ onAddProvider, onUpdateProvider, editingProvider, onCancelEdit }) {
  const [formData, setFormData] = useState(() => getInitialFormData(editingProvider));
  const [availability, setAvailability] = useState(() => getInitialAvailability(editingProvider));
  const [formError, setFormError] = useState("");
  const [message, setMessage] = useState("");

  function handleChange(event) {
    setFormData({ ...formData, [event.target.name]: event.target.value });
  }

  function handleSlotChange(index, event) {
    setAvailability(availability.map((slot, slotIndex) => (
      slotIndex === index
        ? { ...slot, [event.target.name]: event.target.value }
        : slot
    )));
  }

  function addSlot() {
    setAvailability([...availability, { _key: makeSlotKey(), date: "", startTime: "", endTime: "" }]);
  }

  function removeSlot(index) {
    setAvailability(availability.filter((_, slotIndex) => slotIndex !== index));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");
    setMessage("");

    if (availability.length === 0 || availability.some(slot => (
      !slot.date || !slot.startTime || !slot.endTime || slot.startTime >= slot.endTime
    ))) {
      setFormError("Add at least one valid availability time.");
      return;
    }

    try {
      const sanitizedAvailability = availability.map((slot) => ({
        date: slot.date,
        startTime: slot.startTime,
        endTime: slot.endTime,
        ...(slot.isAvailable !== undefined ? { isAvailable: slot.isAvailable } : {}),
      }));
      const payload = {
        ...formData,
        hourlyRate: Number(formData.hourlyRate),
        services: formData.services.split(",").map(service => service.trim()).filter(Boolean),
        availability: sanitizedAvailability,
      };

      if (editingProvider && onUpdateProvider) {
        await onUpdateProvider(editingProvider._id, payload);
        setMessage("Profile updated successfully!");
      } else {
        await onAddProvider(payload);
        setFormData(emptyProvider);
        setAvailability([{ _key: makeSlotKey(), date: "", startTime: "", endTime: "" }]);
        setMessage("Profile submitted successfully! Your listing is pending admin approval before appearing in public search.");
      }
    } catch (error) {
      setFormError(error.message);
    }
  }

  return (
    <section className="provider-form-section" id="provider-form">
      <p className="section-label">For local professionals</p>
      <h2>{editingProvider ? `Update Provider: ${editingProvider.name}` : "Create a provider profile"}</h2>

      <form className={`provider-form${formError ? " form-has-error" : ""}`} onSubmit={handleSubmit}>
        <div className="form-group">
          <label htmlFor="name">Provider name</label>
          <input id="name" name="name" value={formData.name} onChange={handleChange} required />
        </div>

        <div className="form-group">
          <label htmlFor="category">Service category</label>
          <select id="category" name="category" value={formData.category} onChange={handleChange} required>
            <option value="">Choose a service</option>
            {SERVICE_CATEGORIES.map(category => (
              <option key={category} value={category}>{category}</option>
            ))}
          </select>
        </div>

        <div className="form-group">
          <label htmlFor="location">Service location</label>
          <input id="location" name="location" value={formData.location} onChange={handleChange} required />
        </div>

        <div className="form-group">
          <label htmlFor="hourlyRate">Hourly rate (₹)</label>
          <input id="hourlyRate" name="hourlyRate" type="number" min="0" value={formData.hourlyRate} onChange={handleChange} required />
        </div>

        <div className="form-group">
          <label htmlFor="phone">Phone</label>
          <input id="phone" name="phone" type="tel" value={formData.phone} onChange={handleChange} />
        </div>

        <div className="form-group">
          <label htmlFor="email">Email</label>
          <input id="email" name="email" type="email" value={formData.email} onChange={handleChange} />
        </div>

        <div className="form-group full-width">
          <label htmlFor="services">Services offered (comma separated)</label>
          <input id="services" name="services" value={formData.services} onChange={handleChange} placeholder="Repairs, installation, maintenance" />
        </div>

        <div className="form-group full-width">
          <label htmlFor="description">Profile description</label>
          <textarea id="description" name="description" value={formData.description} onChange={handleChange} />
        </div>

        <fieldset className="availability-editor full-width">
          <legend>Availability calendar</legend>
          {availability.map((slot, index) => (
            <div className="availability-row" key={slot._key || index}>
              <label>
                Date
                <input type="date" name="date" value={slot.date} onChange={event => handleSlotChange(index, event)} required />
              </label>
              <label>
                From
                <input type="time" name="startTime" value={slot.startTime} onChange={event => handleSlotChange(index, event)} required />
              </label>
              <label>
                To
                <input type="time" name="endTime" value={slot.endTime} onChange={event => handleSlotChange(index, event)} required />
              </label>
              {availability.length > 1 && (
                <button className="text-button" type="button" onClick={() => removeSlot(index)} aria-label="Remove availability time">
                  Remove
                </button>
              )}
            </div>
          ))}
          <button className="text-button" type="button" onClick={addSlot}>Add another time</button>
        </fieldset>

        {formError && <p className="form-error" key={formError}>{formError}</p>}
        {message && <p className="form-success" key={message}>{message}</p>}
        <FeedbackToast message={message} />

        <div className="provider-form-actions">
          <button className="submit-button" type="submit">
            {editingProvider ? "Update Provider" : "Submit provider profile"}
          </button>
          {editingProvider && (
            <button className="secondary-button" type="button" onClick={onCancelEdit}>
              Cancel edit
            </button>
          )}
        </div>
      </form>
    </section>
  );
}

export default EventForm;