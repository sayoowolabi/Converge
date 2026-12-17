import { bookingStatuses, type BookingStatus } from "@converge/shared";

const exampleStatus: BookingStatus = "rejected";

export default function App() {
  return (
    <main>
      <h1>Converge</h1>
      <p>Booking statuses: {bookingStatuses.join(", ")}</p>
      <p>Example: {exampleStatus}</p>
    </main>
  );
}