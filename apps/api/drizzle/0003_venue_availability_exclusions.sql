-- Custom SQL migration file, put your code below! --
-- Exclude overlapping reserdvations for the same venue
ALTER TABLE venues.venue_availability
    ADD CONSTRAINT venue_availability_overlap_exclusion
    EXCLUDE USING gist (venue_id WITH =, available WITH &&);

--> statement-breakpoint

-- Exclude touching reservations for the same venue
-- (Touching means they share no time, but one starts exactly when the other ends with no gap)
ALTER TABLE venues.venue_availability
    ADD CONSTRAINT venue_availability_touching_exclusion
    EXCLUDE USING gist (venue_id WITH =, available WITH -|-);