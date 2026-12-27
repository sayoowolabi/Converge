import { customType } from "drizzle-orm/pg-core";

// Drizzle doesn't have the types for citext, geographyPoint or tstzrange columns, 
// so the types are defined here 

export const citext = customType<{ data: string }>({
  dataType() {
    return "citext";
  },
});

export const geographyPoint = customType<{ data: string }>({
  dataType() {
    return "geography(Point, 4326)";
  },
});

export const tstzrange = customType<{ data: string }>({
  dataType() {
    return "tstzrange";
  },
});