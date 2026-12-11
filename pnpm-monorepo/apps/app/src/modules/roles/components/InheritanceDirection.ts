/**
 * Not in a "use client" module: the inheritance page, a server component,
 * reads the values of this enum.
 */
export enum InheritanceDirection {
  /** The roles that the role inherits */
  Inherits = "inherits",
  /** The roles that inherit the role */
  InheritedBy = "inherited-by",
}
